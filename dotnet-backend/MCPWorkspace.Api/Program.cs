using System.Text.Json;
using ModelContextProtocol.Client;
using ModelContextProtocol.Protocol;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
builder.Services.AddCors(options =>
{
    options.AddPolicy("ReactFrontend", policy =>
        policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173")
              .AllowAnyHeader()
              .AllowAnyMethod());
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseCors("ReactFrontend");

var mcpUrl = builder.Configuration["Mcp:Url"] ?? "http://127.0.0.1:8000/mcp";
var healthClient = new HttpClient { Timeout = TimeSpan.FromSeconds(3) };

app.MapGet("/", () => Results.Ok(new
{
    message = "MCP Workspace API is running"
}));

app.MapGet("/api/health", async (CancellationToken cancellationToken) =>
{
    var mcpHealthUrl = new Uri(new Uri(mcpUrl), "/health");
    var mcpHealthy = false;
    string? mcpError = null;

    try
    {
        using var response = await healthClient.GetAsync(mcpHealthUrl, cancellationToken);
        mcpHealthy = response.IsSuccessStatusCode;
        if (!mcpHealthy)
        {
            mcpError = $"MCP health check returned {(int)response.StatusCode}.";
        }
    }
    catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
    {
        mcpError = "Python MCP server is not responding on port 8000.";
    }

    return Results.Ok(new
    {
        status = mcpHealthy ? "healthy" : "degraded",
        service = "MCP Workspace .NET API",
        mcp = new
        {
            status = mcpHealthy ? "healthy" : "unavailable",
            url = mcpUrl,
            error = mcpError
        },
        timestamp = DateTime.UtcNow
    });
});

app.MapGet("/api/mcp/tools", async (CancellationToken cancellationToken) =>
{
    try
    {
        await using var client = await CreateMcpClient(cancellationToken);
        var tools = await client.ListToolsAsync(cancellationToken: cancellationToken);

        return Results.Ok(tools.Select(tool => new
        {
            name = tool.Name,
            description = tool.Description
        }));
    }
    catch (Exception ex)
    {
        return Results.Problem(
            title: "MCP connection failed",
            detail: ex.Message,
            statusCode: 502);
    }
});

app.MapPost("/api/mcp/tools/call", async (
    ToolCallRequest body,
    CancellationToken cancellationToken) =>
{
    if (string.IsNullOrWhiteSpace(body.Name))
        return Results.BadRequest(new { message = "Tool name is required." });

    try
    {
        await using var client = await CreateMcpClient(cancellationToken);

        var arguments = body.Arguments?.ToDictionary(
            item => item.Key,
            item => ConvertValue(item.Value));

        var result = await client.CallToolAsync(
            body.Name,
            arguments,
            cancellationToken: cancellationToken);

        return Results.Ok(new
        {
            isError = result.IsError ?? false,
            content = result.Content.Select(block => new
            {
                type = block.Type,
                text = block is TextContentBlock textBlock ? textBlock.Text : null
            }),
            structuredContent = result.StructuredContent
        });
    }
    catch (Exception ex)
    {
        return Results.Problem(
            title: "MCP execution failed",
            detail: ex.Message,
            statusCode: 502);
    }
});

app.Run();

async Task<McpClient> CreateMcpClient(CancellationToken cancellationToken)
{
    var transport = new HttpClientTransport(
        new HttpClientTransportOptions
        {
            Endpoint = new Uri(mcpUrl),
            TransportMode = HttpTransportMode.StreamableHttp
        });

    return await McpClient.CreateAsync(
        transport,
        cancellationToken: cancellationToken);
}

static object? ConvertValue(JsonElement value)
{
    return value.ValueKind switch
    {
        JsonValueKind.String => value.GetString(),
        JsonValueKind.Number => value.TryGetInt64(out var number)
            ? number
            : value.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        JsonValueKind.Null => null,
        JsonValueKind.Object => value.EnumerateObject().ToDictionary(
            property => property.Name,
            property => ConvertValue(property.Value)),
        JsonValueKind.Array => value.EnumerateArray().Select(ConvertValue).ToArray(),
        _ => null
    };
}

public sealed class ToolCallRequest
{
    public string Name { get; set; } = "";
    public Dictionary<string, JsonElement>? Arguments { get; set; }
}
