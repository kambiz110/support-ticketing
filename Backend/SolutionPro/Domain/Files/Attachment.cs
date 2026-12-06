using SolutionPro.Domain.Common;

namespace SolutionPro.Domain.Files;

/// <summary>
/// A stored file linked to any owner (service request, work log, ...). Files live outside the web root
/// and are served only through an authorized download endpoint.
/// </summary>
public class Attachment : BaseEntity
{
    public string OwnerType { get; set; } = string.Empty;
    public Guid OwnerId { get; set; }
    public string FileName { get; set; } = string.Empty;
    public string StoredName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long SizeBytes { get; set; }
    public Guid UploadedByUserId { get; set; }
    public DateTime CreatedAt { get; set; }
}
