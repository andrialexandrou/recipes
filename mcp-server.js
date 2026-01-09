#!/usr/bin/env node

/**
 * Sous Recipe Manager MCP Server
 *
 * Provides AI assistants with tools to read, create, and update recipes
 * in the Sous recipe management application.
 *
 * Available tools:
 * - list_recipes: Get all recipes for a user
 * - get_recipe: Get a specific recipe by ID
 * - create_recipe: Create a new recipe
 * - update_recipe: Update an existing recipe
 * - search_recipes: Search recipes by title or content
 */

require('dotenv').config();
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

// Firebase Admin SDK
let admin = null;
let db = null;
let useFirebase = false;

try {
  admin = require('firebase-admin');

  const hasFirebaseConfig = !!(process.env.FIREBASE_PROJECT_ID);

  if (hasFirebaseConfig) {
    // Initialize Firebase Admin
    if (!admin.apps.length) {
      const config = {
        projectId: process.env.FIREBASE_PROJECT_ID,
      };

      // If service account key is provided as JSON string
      if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        try {
          config.credential = admin.credential.cert(
            JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)
          );
        } catch (e) {
          console.error('Failed to parse Firebase service account key:', e);
        }
      }

      admin.initializeApp(config);
    }

    db = admin.firestore();
    useFirebase = true;
    console.error('✅ Firebase initialized for MCP server');
  }
} catch (error) {
  console.error('⚠️  Firebase not available, using memory storage:', error.message);
}

// In-memory storage fallback
let memoryRecipes = [];

/**
 * Helper function to build user query for Firebase
 */
function buildUserQuery(collection, username, userId) {
  if (userId) {
    return collection.where('userId', '==', userId);
  }
  return collection.where('username', '==', username);
}

/**
 * Get all recipes for a user
 */
async function listRecipes(username, userId = null) {
  if (useFirebase && db) {
    try {
      const query = buildUserQuery(db.collection('recipes'), username, userId)
        .orderBy('updatedAt', 'desc');
      const querySnapshot = await query.get();

      return querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate?.()?.toISOString() || doc.data().createdAt,
        updatedAt: doc.data().updatedAt?.toDate?.()?.toISOString() || doc.data().updatedAt
      }));
    } catch (error) {
      console.error('Firebase error, falling back to memory:', error);
      return memoryRecipes.filter(r => r.username === username);
    }
  }

  return memoryRecipes.filter(r => r.username === username);
}

/**
 * Get a specific recipe by ID
 */
async function getRecipe(recipeId, username, userId = null) {
  if (useFirebase && db) {
    try {
      const docRef = db.collection('recipes').doc(recipeId);
      const docSnap = await docRef.get();

      if (!docSnap.exists) {
        throw new Error('Recipe not found');
      }

      const recipeData = docSnap.data();
      const belongsToUser = userId
        ? recipeData.userId === userId
        : recipeData.username === username;

      if (!belongsToUser) {
        throw new Error('Recipe not found or access denied');
      }

      return {
        id: docSnap.id,
        ...recipeData,
        createdAt: recipeData.createdAt?.toDate?.()?.toISOString() || recipeData.createdAt,
        updatedAt: recipeData.updatedAt?.toDate?.()?.toISOString() || recipeData.updatedAt
      };
    } catch (error) {
      if (error.message.includes('not found')) {
        throw error;
      }
      console.error('Firebase error, falling back to memory:', error);
      const recipe = memoryRecipes.find(r => r.id === recipeId && r.username === username);
      if (!recipe) {
        throw new Error('Recipe not found');
      }
      return recipe;
    }
  }

  const recipe = memoryRecipes.find(r => r.id === recipeId && r.username === username);
  if (!recipe) {
    throw new Error('Recipe not found');
  }
  return recipe;
}

/**
 * Create a new recipe
 */
async function createRecipe(username, title, content, userId = null) {
  const recipeData = {
    title: title || '',
    content: content || '',
    username: username,
    userId: userId || null,
  };

  if (useFirebase && db) {
    try {
      const newRecipe = {
        ...recipeData,
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };

      const docRef = await db.collection('recipes').add(newRecipe);

      return {
        id: docRef.id,
        ...recipeData,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      console.error('Firebase error, falling back to memory:', error);
      // Fall through to memory storage
    }
  }

  // Memory storage
  const newRecipe = {
    id: Date.now().toString(),
    ...recipeData,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  memoryRecipes.push(newRecipe);
  return newRecipe;
}

/**
 * Update an existing recipe
 */
async function updateRecipe(recipeId, username, updates, userId = null) {
  if (useFirebase && db) {
    try {
      const docRef = db.collection('recipes').doc(recipeId);
      const docSnap = await docRef.get();

      if (!docSnap.exists) {
        throw new Error('Recipe not found');
      }

      const recipeData = docSnap.data();
      const belongsToUser = userId
        ? recipeData.userId === userId
        : recipeData.username === username;

      if (!belongsToUser) {
        throw new Error('Recipe not found or access denied');
      }

      const updateData = {
        updatedAt: admin.firestore.FieldValue.serverTimestamp()
      };

      if (updates.title !== undefined) updateData.title = updates.title;
      if (updates.content !== undefined) updateData.content = updates.content;

      await docRef.update(updateData);

      return {
        id: recipeId,
        ...recipeData,
        ...updates,
        updatedAt: new Date().toISOString()
      };
    } catch (error) {
      if (error.message.includes('not found')) {
        throw error;
      }
      console.error('Firebase error, falling back to memory:', error);
      // Fall through to memory storage
    }
  }

  // Memory storage
  const recipeIndex = memoryRecipes.findIndex(r => r.id === recipeId && r.username === username);
  if (recipeIndex === -1) {
    throw new Error('Recipe not found');
  }

  const recipe = memoryRecipes[recipeIndex];
  if (updates.title !== undefined) recipe.title = updates.title;
  if (updates.content !== undefined) recipe.content = updates.content;
  recipe.updatedAt = new Date().toISOString();

  return recipe;
}

/**
 * Search recipes by title or content
 */
async function searchRecipes(username, query, userId = null) {
  const recipes = await listRecipes(username, userId);
  const lowerQuery = query.toLowerCase();

  return recipes.filter(recipe =>
    recipe.title.toLowerCase().includes(lowerQuery) ||
    recipe.content.toLowerCase().includes(lowerQuery)
  );
}

// Create MCP server
const server = new Server(
  {
    name: 'sous-recipe-server',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Register tool list handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'list_recipes',
        description: 'Get all recipes for a user. Returns a list of recipes with their IDs, titles, content, and metadata.',
        inputSchema: {
          type: 'object',
          properties: {
            username: {
              type: 'string',
              description: 'The username of the recipe owner'
            },
            userId: {
              type: 'string',
              description: 'Optional: The Firebase user ID for authentication'
            }
          },
          required: ['username']
        }
      },
      {
        name: 'get_recipe',
        description: 'Get a specific recipe by its ID. Returns the full recipe details including title, content (in Markdown format), and metadata.',
        inputSchema: {
          type: 'object',
          properties: {
            recipeId: {
              type: 'string',
              description: 'The ID of the recipe to retrieve'
            },
            username: {
              type: 'string',
              description: 'The username of the recipe owner'
            },
            userId: {
              type: 'string',
              description: 'Optional: The Firebase user ID for authentication'
            }
          },
          required: ['recipeId', 'username']
        }
      },
      {
        name: 'create_recipe',
        description: 'Create a new recipe. The content should be in Markdown format and can include ingredients, instructions, and any other recipe details.',
        inputSchema: {
          type: 'object',
          properties: {
            username: {
              type: 'string',
              description: 'The username of the recipe owner'
            },
            title: {
              type: 'string',
              description: 'The title of the recipe'
            },
            content: {
              type: 'string',
              description: 'The recipe content in Markdown format (ingredients, instructions, etc.)'
            },
            userId: {
              type: 'string',
              description: 'Optional: The Firebase user ID for authentication'
            }
          },
          required: ['username', 'title', 'content']
        }
      },
      {
        name: 'update_recipe',
        description: 'Update an existing recipe. You can update the title, content, or both. Content should be in Markdown format.',
        inputSchema: {
          type: 'object',
          properties: {
            recipeId: {
              type: 'string',
              description: 'The ID of the recipe to update'
            },
            username: {
              type: 'string',
              description: 'The username of the recipe owner'
            },
            title: {
              type: 'string',
              description: 'Optional: The new title for the recipe'
            },
            content: {
              type: 'string',
              description: 'Optional: The new content in Markdown format'
            },
            userId: {
              type: 'string',
              description: 'Optional: The Firebase user ID for authentication'
            }
          },
          required: ['recipeId', 'username']
        }
      },
      {
        name: 'search_recipes',
        description: 'Search for recipes by title or content. Returns recipes that match the search query.',
        inputSchema: {
          type: 'object',
          properties: {
            username: {
              type: 'string',
              description: 'The username of the recipe owner'
            },
            query: {
              type: 'string',
              description: 'The search query to match against recipe titles and content'
            },
            userId: {
              type: 'string',
              description: 'Optional: The Firebase user ID for authentication'
            }
          },
          required: ['username', 'query']
        }
      }
    ]
  };
});

// Register tool call handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'list_recipes': {
        const recipes = await listRecipes(args.username, args.userId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(recipes, null, 2)
            }
          ]
        };
      }

      case 'get_recipe': {
        const recipe = await getRecipe(args.recipeId, args.username, args.userId);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(recipe, null, 2)
            }
          ]
        };
      }

      case 'create_recipe': {
        const recipe = await createRecipe(
          args.username,
          args.title,
          args.content,
          args.userId
        );
        return {
          content: [
            {
              type: 'text',
              text: `Recipe created successfully!\n\n${JSON.stringify(recipe, null, 2)}`
            }
          ]
        };
      }

      case 'update_recipe': {
        const updates = {};
        if (args.title !== undefined) updates.title = args.title;
        if (args.content !== undefined) updates.content = args.content;

        const recipe = await updateRecipe(
          args.recipeId,
          args.username,
          updates,
          args.userId
        );
        return {
          content: [
            {
              type: 'text',
              text: `Recipe updated successfully!\n\n${JSON.stringify(recipe, null, 2)}`
            }
          ]
        };
      }

      case 'search_recipes': {
        const recipes = await searchRecipes(args.username, args.query, args.userId);
        return {
          content: [
            {
              type: 'text',
              text: `Found ${recipes.length} recipe(s):\n\n${JSON.stringify(recipes, null, 2)}`
            }
          ]
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: 'text',
          text: `Error: ${error.message}`
        }
      ],
      isError: true
    };
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Sous Recipe MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});
