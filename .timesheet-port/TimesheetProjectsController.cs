using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using PerformanceApi.Services;

namespace PerformanceApi.Controllers;

[ApiController]
[Authorize]
[Route("api/timesheet")]
public class TimesheetProjectsController(TimesheetProjectsService service) : ControllerBase
{
    public record CreateProjectRequest(string Name, string? Description, decimal TotalHours,
        DateOnly StartDate, DateOnly EndDate);
    public record CreateTaskRequest(string Name, string? Description, DateOnly StartDate,
        DateOnly EndDate, int ProjectId, int ManagerId);
    public record AssignProjectRequest(List<int> ManagerIds);
    public record AssignTaskRequest(List<int> EmployeeIds);

    private async Task<IActionResult> WithUser(Func<int, Task<IActionResult>> action)
    {
        if (!int.TryParse(User.FindFirst("userId")?.Value, out int userId))
            return Unauthorized();

        try
        {
            return await action(userId);
        }
        catch (KeyNotFoundException ex)
        {
            return NotFound(new { message = ex.Message });
        }
        catch (UnauthorizedAccessException ex)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new { message = ex.Message });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
    }

    [Authorize(Policy = "Manager")]
    [HttpGet("manager/me")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public Task<IActionResult> Me() => WithUser(id => Task.FromResult<IActionResult>(Ok(new { id })));

    [Authorize(Policy = "Manager")]
    [HttpGet("manager/projects")]
    public Task<IActionResult> ManagerProjects() =>
        WithUser(async id => Ok(await service.GetManagerProjects(id)));

    [Authorize(Policy = "Manager")]
    [HttpGet("manager/employees")]
    public Task<IActionResult> Employees() => WithUser(async id => Ok(await service.GetEmployees(id)));

    [Authorize(Policy = "Manager")]
    [HttpGet("manager/tasks")]
    public Task<IActionResult> Tasks([FromQuery] int projectId) => WithUser(async id =>
    {
        if (projectId <= 0)
            return BadRequest(new { message = "Select a project first." });

        return Ok(await service.GetTasks(id, projectId));
    });

    [Authorize(Policy = "Manager")]
    [HttpPost("manager/tasks")]
    public Task<IActionResult> CreateTask(CreateTaskRequest request) => WithUser(async id =>
    {
        if (request.ManagerId != id)
            return BadRequest(new { message = "The manager has changed. Reload the page and try again." });

        return Ok(await service.CreateTask(id, request.ProjectId, request.Name, request.Description,
            request.StartDate, request.EndDate));
    });

    [Authorize(Policy = "Manager")]
    [HttpDelete("manager/tasks/{taskId:int}")]
    public Task<IActionResult> DeleteTask(int taskId) => WithUser(async id =>
    {
        await service.DeleteTask(id, taskId);
        return NoContent();
    });

    [Authorize(Policy = "Manager")]
    [HttpGet("manager/tasks/{taskId:int}/employees")]
    public Task<IActionResult> AssignedEmployees(int taskId) =>
        WithUser(async id => Ok(await service.GetAssignedEmployees(id, taskId)));

    [Authorize(Policy = "Manager")]
    [HttpPost("manager/tasks/{taskId:int}/assign")]
    public Task<IActionResult> AssignTask(int taskId, AssignTaskRequest request) => WithUser(async id =>
    {
        await service.AssignTask(id, taskId, request.EmployeeIds);
        return NoContent();
    });

    [Authorize(Roles = "Admin")]
    [HttpGet("projectmanager/projects")]
    public async Task<IActionResult> Projects() => Ok(await service.GetProjects());

    [Authorize(Roles = "Admin")]
    [HttpPost("projectmanager/projects")]
    public Task<IActionResult> CreateProject(CreateProjectRequest request) =>
        WithUser(async id => Ok(await service.CreateProject(id, request.Name, request.Description,
            request.TotalHours, request.StartDate, request.EndDate)));

    [Authorize(Roles = "Admin")]
    [HttpDelete("projectmanager/projects/{projectId:int}")]
    public Task<IActionResult> DeleteProject(int projectId) => WithUser(async id =>
    {
        await service.DeleteProject(id, projectId);
        return NoContent();
    });

    [Authorize(Roles = "Admin")]
    [HttpGet("projectmanager/managers")]
    public async Task<IActionResult> Managers() => Ok(await service.GetManagers());

    [Authorize(Roles = "Admin")]
    [HttpGet("projectmanager/projects/{projectId:int}/managers")]
    public async Task<IActionResult> AssignedManagers(int projectId) =>
        Ok(await service.GetAssignedManagers(projectId));

    [Authorize(Roles = "Admin")]
    [HttpPost("projectmanager/projects/{projectId:int}/assign")]
    public Task<IActionResult> AssignProject(int projectId, AssignProjectRequest request) =>
        WithUser(async id =>
        {
            await service.AssignProject(id, projectId, request.ManagerIds);
            return NoContent();
        });
}
