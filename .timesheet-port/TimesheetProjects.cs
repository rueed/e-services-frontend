using System.ComponentModel.DataAnnotations;
using Microsoft.EntityFrameworkCore;

namespace PerformanceApi.Models;

public class TimesheetProject
{
    public int Id { get; set; }
    [MaxLength(200)] public string Name { get; set; } = "";
    [MaxLength(500)] public string Description { get; set; } = "";
    [Precision(18, 2)] public decimal TotalHours { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public int CreatedById { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public User CreatedBy { get; set; } = null!;
    public ICollection<TimesheetProjectManager> ManagerAssignments { get; set; } = [];
}

[PrimaryKey(nameof(ProjectId), nameof(ManagerId))]
public class TimesheetProjectManager
{
    public int ProjectId { get; set; }
    public TimesheetProject Project { get; set; } = null!;
    public int ManagerId { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public User Manager { get; set; } = null!;
    public int AssignedById { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public User AssignedBy { get; set; } = null!;
}

public class TimesheetManagedTask
{
    public int Id { get; set; }
    [MaxLength(200)] public string Name { get; set; } = "";
    [MaxLength(500)] public string Description { get; set; } = "";
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public bool IsActive { get; set; } = true;
    public int ProjectId { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public TimesheetProject Project { get; set; } = null!;
    public int CreatedByManagerId { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public User CreatedByManager { get; set; } = null!;
}

[PrimaryKey(nameof(TaskId), nameof(EmployeeId))]
public class TimesheetManagedTaskAssignment
{
    public int TaskId { get; set; }
    public TimesheetManagedTask Task { get; set; } = null!;
    public int EmployeeId { get; set; }
    [DeleteBehavior(DeleteBehavior.Restrict)] public User Employee { get; set; } = null!;
}
