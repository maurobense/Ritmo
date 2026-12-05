using System.Xml;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.EntityFrameworkCore;

namespace Ritmo;

// Infrastructure shared by the app, separate from every user's diary and never exposed by the API.
public sealed class ProtectionKey
{
    public int Id
    {
        get; set;
    }
    public string? FriendlyName
    {
        get; set;
    }
    public required string Xml
    {
        get; set;
    }
}

public sealed class DatabaseProtectionKeys(string connection) : IXmlRepository
{
    private readonly DbContextOptions<RitmoDb> options = new DbContextOptionsBuilder<RitmoDb>().UseSqlServer(connection).Options;

    public IReadOnlyCollection<XElement> GetAllElements()
    {
        using var db = new RitmoDb(options);
        return db.ProtectionKeys.AsNoTracking().OrderBy(k => k.Id)
            .Select(k => k.Xml).ToList()
            .Select(xml =>
            {
                using var text = new StringReader(xml);
                using var reader = XmlReader.Create(text, new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
                return XElement.Load(reader);
            }).ToArray();
    }

    public void StoreElement(XElement element, string friendlyName)
    {
        using var db = new RitmoDb(options);
        db.ProtectionKeys.Add(new ProtectionKey { FriendlyName = friendlyName, Xml = element.ToString(SaveOptions.DisableFormatting) });
        db.SaveChanges();
    }
}

