namespace SolutionPro.Application.Common.Models;

/// <summary>
/// Common paging/filter contract shared by list queries. Values are clamped so a bad client cannot
/// request an unbounded page.
/// </summary>
public class PageQuery
{
    public const int MaxPageSize = 100;
    private int _page = 1;
    private int _pageSize = 20;

    public int Page
    {
        get => _page;
        set => _page = value < 1 ? 1 : value;
    }

    public int PageSize
    {
        get => _pageSize;
        set => _pageSize = value switch
        {
            < 1 => 20,
            > MaxPageSize => MaxPageSize,
            _ => value
        };
    }

    public string? Search { get; set; }

    public int Skip => (Page - 1) * PageSize;
}
