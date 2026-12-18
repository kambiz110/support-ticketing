using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using SolutionPro.Application;
using SolutionPro.EndPointApi.Middleware;
using SolutionPro.Infrastructure;
using SolutionPro.Infrastructure.Identity;
using SolutionPro.Persistence;
using SolutionPro.Persistence.Context;
using System.Text;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "سامانه مدیریت درخواست‌ها و وظایف اداره فناوری اطلاعات",
        Version = "v1"
    });

    var scheme = new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "توکن دسترسی را به شکل: Bearer {token} وارد کنید",
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
    };

    options.AddSecurityDefinition("Bearer", scheme);
    options.AddSecurityRequirement(new OpenApiSecurityRequirement { [scheme] = Array.Empty<string>() });
});

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

var connectionString = builder.Configuration.GetConnectionString("Default")
    ?? throw new InvalidOperationException("ConnectionStrings:Default در تنظیمات تعریف نشده است.");
builder.Services.AddPersistence(connectionString);

var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidAudience = jwtOptions.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });

builder.Services.AddAuthorization();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod();
        }
    });
});

var app = builder.Build();

// The schema is created and upgraded only through migrations (SQL Server).
//await using (var scope = app.Services.CreateAsyncScope())
//{
//    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
//    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

//    await db.Database.MigrateAsync();

//    var adminPassword = builder.Configuration["Seed:AdminPassword"];
//    var seedDemoData = builder.Configuration.GetValue("Seed:DemoData", false);

//    if (string.IsNullOrWhiteSpace(adminPassword))
//    {
//        logger.LogWarning("Seed:AdminPassword تنظیم نشده است؛ داده اولیه ایجاد نشد.");
//    }
//    else
//    {
//        try
//        {
//            await DatabaseSeeder.SeedAsync(app.Services, adminPassword, seedDemoData);
//            logger.LogInformation("Seed data applied.");
//        }
//        catch (Exception exception)
//        {
//            logger.LogError(exception, "Seeding failed.");
//            throw;
//        }
//    }
//}

app.UseMiddleware<ExceptionHandlingMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options => options.SwaggerEndpoint("/swagger/v1/swagger.json", "IT Management API v1"));
}

// Security headers — effective in all environments, stricter under HTTPS in Production.
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        var headers = context.Response.Headers;

        // Prevent MIME-type sniffing.
        if (!headers.ContainsKey("X-Content-Type-Options"))
            headers.Append("X-Content-Type-Options", "nosniff");

        // Prevent clickjacking; API is consumed by same-origin SPA.
        if (!headers.ContainsKey("X-Frame-Options"))
            headers.Append("X-Frame-Options", "DENY");

        // Limit referrer information sent to other origins.
        if (!headers.ContainsKey("Referrer-Policy"))
            headers.Append("Referrer-Policy", "strict-origin-when-cross-origin");

        // Restrict powerful browser features.
        if (!headers.ContainsKey("Permissions-Policy"))
            headers.Append("Permissions-Policy", "geolocation=(), microphone=(), camera=(), payment=(), usb=()");

        return Task.CompletedTask;
    });

    await next();
});

if (!app.Environment.IsDevelopment())
{
    // Enforce HTTPS and HSTS only in non-development environments.
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

app.Run();

public partial class Program;
