# Sous Recipe Manager MCP Server

This MCP (Model Context Protocol) server enables AI assistants like Claude to interact with your Sous recipe manager directly from chat sessions. You can read, create, update, and search your recipes using natural language.

## Features

The MCP server provides the following tools:

- **list_recipes** - Get all recipes for a user
- **get_recipe** - Get a specific recipe by ID
- **create_recipe** - Create a new recipe with title and content (in Markdown)
- **update_recipe** - Update an existing recipe's title or content
- **search_recipes** - Search recipes by title or content

## Installation

### 1. Prerequisites

- Node.js installed
- Your Sous recipe manager app already set up with Firebase credentials in `.env`

### 2. Install Dependencies

Dependencies are already installed when you run `npm install` in the main project.

### 3. Configure Claude Desktop

Add the MCP server to your Claude Desktop configuration file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

Add this configuration:

```json
{
  "mcpServers": {
    "sous-recipes": {
      "command": "node",
      "args": ["/absolute/path/to/recipes/mcp-server.js"],
      "env": {
        "FIREBASE_PROJECT_ID": "your-project-id",
        "FIREBASE_SERVICE_ACCOUNT_KEY": "{\"type\":\"service_account\",...}"
      }
    }
  }
}
```

**Important**: Replace `/absolute/path/to/recipes/` with the actual absolute path to this directory.

You can also use npm to run the server:

```json
{
  "mcpServers": {
    "sous-recipes": {
      "command": "npm",
      "args": ["run", "mcp"],
      "cwd": "/absolute/path/to/recipes",
      "env": {
        "FIREBASE_PROJECT_ID": "your-project-id",
        "FIREBASE_SERVICE_ACCOUNT_KEY": "{\"type\":\"service_account\",...}"
      }
    }
  }
}
```

### 4. Get Your Firebase Credentials

Copy the credentials from your existing `.env` file:

```bash
cat .env
```

Add the `FIREBASE_PROJECT_ID` and `FIREBASE_SERVICE_ACCOUNT_KEY` values to the MCP server configuration.

### 5. Restart Claude Desktop

After updating the configuration, restart Claude Desktop to load the MCP server.

## Usage Examples

Once configured, you can interact with your recipes in Claude Desktop using natural language:

### List all recipes
```
Show me all my recipes
```

### Get a specific recipe
```
Get the recipe with ID "abc123"
```

### Create a new recipe
```
Create a new recipe called "Chocolate Chip Cookies" with this content:

## Ingredients
- 2 cups flour
- 1 cup sugar
- 1 cup chocolate chips

## Instructions
1. Mix dry ingredients
2. Add wet ingredients
3. Bake at 350°F for 12 minutes
```

### Update a recipe
```
Update recipe "abc123" to change the title to "Best Chocolate Chip Cookies Ever"
```

### Search recipes
```
Search my recipes for "pasta"
```

## Technical Details

### Authentication

The MCP server requires a `username` parameter for all operations. Optionally, you can provide a `userId` (Firebase UID) for stronger authentication.

### Data Storage

The server works with both Firebase and in-memory storage:

- If Firebase is configured, it reads/writes to your Firestore database
- If Firebase is not available, it falls back to in-memory storage (data will be lost when the server restarts)

### Recipe Format

Recipes are stored with the following structure:

```json
{
  "id": "unique-id",
  "title": "Recipe Title",
  "content": "Markdown content with ingredients and instructions",
  "username": "user-username",
  "userId": "firebase-uid-or-null",
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-01T00:00:00.000Z"
}
```

The `content` field supports full Markdown formatting including:
- Headers (##)
- Lists (-, *)
- Bold (**text**)
- Italic (*text*)
- Links
- Images

## Testing

You can test the MCP server directly from the command line:

```bash
npm run mcp
```

The server runs on stdio and waits for MCP protocol messages.

## Troubleshooting

### Server not appearing in Claude Desktop

1. Check that the path in `claude_desktop_config.json` is absolute and correct
2. Verify that Node.js is in your PATH
3. Check the Claude Desktop logs for errors
4. Restart Claude Desktop after making configuration changes

### Firebase connection errors

1. Verify your `.env` file has the correct Firebase credentials
2. Check that the service account JSON is properly formatted (no extra spaces or newlines)
3. Ensure your Firebase project ID matches your actual Firebase project

### Server crashes

Check the console output for error messages. Common issues:
- Missing dependencies: Run `npm install`
- Invalid Firebase credentials: Verify your `.env` file
- Permission errors: Ensure the MCP server file is executable (`chmod +x mcp-server.js`)

## Development

To modify the MCP server:

1. Edit `mcp-server.js`
2. Restart Claude Desktop to reload the server
3. Test your changes by interacting with recipes in Claude

## Support

For issues or questions:
- Check the main [README.md](README.md) for general app documentation
- Review the [FEATURES.md](FEATURES.md) for feature details
- File an issue in the repository

## License

Same as the main Sous application - All rights reserved.
