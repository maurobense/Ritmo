using Ritmo;

var builder = WebApplication.CreateBuilder(args);
builder.AddRitmoBackend();

var app = builder.Build();
app.UseRitmoBackend();
app.Run();
