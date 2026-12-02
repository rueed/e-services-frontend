using System.Data;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using PerformanceApi.Data;
using PerformanceApi.Models;

namespace PerformanceApi.Services;

public record TimesheetProjectItem(int Id, string Name, string Description, decimal TotalHours,
    bool IsActive, DateOnly StartDate, DateOnly EndDate);
public record TimesheetPerson(int Id, string Name);
public record TimesheetManagedTaskItem(int Id, string Name, string Description, DateOnly StartDate,
    DateOnly EndDate, bool IsEnded, int ProjectId, string ProjectName, string CreatedByName);

public class TimesheetProjectsService(AppDbContext db)
{
    private static readonly Expression<Func<TimesheetProject, TimesheetProjectItem>> ProjectItem =
        p => new(p.Id, p.Name, p.Description, p.TotalHours, p.IsActive, p.StartDate, p.EndDate);

    private IQueryable<User> Managers() => db.Users.Where(u => u.IsActive && u.Role == Role.Employee
        && db.Users.Any(report => report.ManagerId == u.Id && report.IsActive));

    private IQueryable<User> Team(int managerId) =>
        db.Users.Where(u => u.IsActive && u.ManagerId == managerId);

    private IQueryable<TimesheetProject> AssignedProjects(int managerId) =>
        db.TimesheetProjects.Where(p => p.IsActive && p.ManagerAssignments.Any(a => a.ManagerId == managerId));

    private IQueryable<TimesheetManagedTask> OwnedTasks(int managerId) =>
        db.TimesheetManagedTasks.Where(t => t.IsActive && t.CreatedByManagerId == managerId
            && t.Project.IsActive && t.Project.ManagerAssignments.Any(a => a.ManagerId == managerId));

    public Task<List<TimesheetProjectItem>> GetProjects() => db.TimesheetProjects
        .Where(p => p.IsActive).OrderByDescending(p => p.CreatedAt).Select(ProjectItem).ToListAsync();

    public Task<List<TimesheetProjectItem>> GetManagerProjects(int managerId) =>
        AssignedProjects(managerId).OrderBy(p => p.Name).Select(ProjectItem).ToListAsync();

    public Task<List<TimesheetPerson>> GetManagers() => Managers().OrderBy(u => u.FullName)
        .Select(u => new TimesheetPerson(u.Id, u.FullName)).ToListAsync();

    public Task<List<TimesheetPerson>> GetEmployees(int managerId) => Team(managerId).OrderBy(u => u.FullName)
        .Select(u => new TimesheetPerson(u.Id, u.FullName)).ToListAsync();

    public Task<List<int>> GetAssignedManagers(int projectId) => db.TimesheetProjectManagers
        .Where(a => a.ProjectId == projectId && a.Project.IsActive).Select(a => a.ManagerId).ToListAsync();

    public Task<List<int>> GetAssignedEmployees(int managerId, int taskId)
    {
        var tasks = OwnedTasks(managerId);
        var team = Team(managerId);
        return db.TimesheetManagedTaskAssignments
            .Where(a => a.TaskId == taskId && tasks.Any(t => t.Id == a.TaskId)
                && team.Any(u => u.Id == a.EmployeeId))
            .Select(a => a.EmployeeId).ToListAsync();
    }

    public Task<List<TimesheetManagedTaskItem>> GetTasks(int managerId, int projectId)
    {
        DateOnly today = DateOnly.FromDateTime(DateTime.Today);
        return OwnedTasks(managerId)
            .Where(t => t.ProjectId == projectId && t.StartDate <= today && t.EndDate >= today)
            .OrderByDescending(t => t.EndDate)
            .Select(t => new TimesheetManagedTaskItem(t.Id, t.Name, t.Description, t.StartDate,
                t.EndDate, false, t.ProjectId, t.Project.Name, t.CreatedByManager.FullName))
            .ToListAsync();
    }

    public async Task<TimesheetProjectItem> CreateProject(int creatorId, string name, string? description,
        decimal totalHours, DateOnly startDate, DateOnly endDate)
    {
        ValidateDetails(name, description, startDate, endDate);
        if (totalHours <= 0)
            throw new InvalidOperationException("Total hours must be greater than zero.");

        var project = new TimesheetProject
        {
            Name = name.Trim(), Description = description?.Trim() ?? "", TotalHours = totalHours,
            StartDate = startDate, EndDate = endDate, CreatedById = creatorId
        };
        db.TimesheetProjects.Add(project);
        await db.SaveChangesAsync();
        return new(project.Id, project.Name, project.Description, project.TotalHours, project.IsActive,
            project.StartDate, project.EndDate);
    }

    public async Task DeleteProject(int creatorId, int projectId)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var project = await db.TimesheetProjects.FindAsync(projectId)
            ?? throw new KeyNotFoundException("Project not found.");
        if (project.CreatedById != creatorId)
            throw new UnauthorizedAccessException("Only the project creator can delete this project.");

        project.IsActive = false;
        await db.SaveChangesAsync();
        await db.TimesheetManagedTasks.Where(t => t.ProjectId == projectId && t.IsActive)
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.IsActive, false));
        await transaction.CommitAsync();
    }

    public async Task AssignProject(int creatorId, int projectId, List<int> managerIds)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        if (!await db.TimesheetProjects.AnyAsync(p => p.Id == projectId && p.IsActive))
            throw new InvalidOperationException("Project not found or inactive.");

        var ids = managerIds.Distinct().ToArray();
        if (ids.Length == 0 || await Managers().CountAsync(u => ids.Contains(u.Id)) != ids.Length)
            throw new InvalidOperationException("Select at least one valid manager.");

        var assigned = await db.TimesheetProjectManagers.Where(a => a.ProjectId == projectId && ids.Contains(a.ManagerId))
            .Select(a => a.ManagerId).ToListAsync();
        db.TimesheetProjectManagers.AddRange(ids.Except(assigned).Select(id => new TimesheetProjectManager
        {
            ProjectId = projectId, ManagerId = id, AssignedById = creatorId
        }));
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    public async Task<TimesheetManagedTaskItem> CreateTask(int managerId, int projectId, string name,
        string? description, DateOnly startDate, DateOnly endDate)
    {
        ValidateDetails(name, description, startDate, endDate);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var project = await AssignedProjects(managerId).SingleOrDefaultAsync(p => p.Id == projectId)
            ?? throw new InvalidOperationException("This project is not assigned to you or is inactive.");

        if (startDate < project.StartDate || endDate > project.EndDate)
            throw new InvalidOperationException("Task dates must fall within the project dates.");

        var managerName = await db.Users.Where(u => u.Id == managerId).Select(u => u.FullName).SingleAsync();
        var task = new TimesheetManagedTask
        {
            ProjectId = projectId, CreatedByManagerId = managerId, Name = name.Trim(),
            Description = description?.Trim() ?? "", StartDate = startDate, EndDate = endDate
        };
        db.TimesheetManagedTasks.Add(task);
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return new(task.Id, task.Name, task.Description, task.StartDate, task.EndDate, false,
            projectId, project.Name, managerName);
    }

    public async Task DeleteTask(int managerId, int taskId)
    {
        int updated = await OwnedTasks(managerId).Where(t => t.Id == taskId)
            .ExecuteUpdateAsync(setters => setters.SetProperty(t => t.IsActive, false));
        if (updated == 0)
            throw new KeyNotFoundException("Task not found or not available to you.");
    }

    public async Task AssignTask(int managerId, int taskId, List<int> employeeIds)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable);
        var task = await OwnedTasks(managerId).SingleOrDefaultAsync(t => t.Id == taskId)
            ?? throw new KeyNotFoundException("Task not found or not available to you.");
        DateOnly today = DateOnly.FromDateTime(DateTime.Today);
        if (today < task.StartDate || today > task.EndDate)
            throw new InvalidOperationException("Tasks can only be assigned between their start and end dates.");

        var ids = employeeIds.Distinct().ToArray();
        if (ids.Length == 0)
            throw new InvalidOperationException("Select at least one employee.");
        if (await Team(managerId).CountAsync(u => ids.Contains(u.Id)) != ids.Length)
            throw new UnauthorizedAccessException("You can only assign tasks to your team.");

        var assigned = await db.TimesheetManagedTaskAssignments.Where(a => a.TaskId == taskId && ids.Contains(a.EmployeeId))
            .Select(a => a.EmployeeId).ToListAsync();
        db.TimesheetManagedTaskAssignments.AddRange(ids.Except(assigned).Select(id => new TimesheetManagedTaskAssignment
        {
            TaskId = taskId, EmployeeId = id
        }));
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    private static void ValidateDetails(string name, string? description, DateOnly startDate, DateOnly endDate)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Length > 200)
            throw new InvalidOperationException("Enter a name up to 200 characters.");
        if (description?.Length > 500)
            throw new InvalidOperationException("Description is too long (max 500 characters).");
        if (startDate < DateOnly.FromDateTime(DateTime.Today))
            throw new InvalidOperationException("Start date must be today or later.");
        if (endDate <= startDate)
            throw new InvalidOperationException("End date must be after the start date.");
    }
}
