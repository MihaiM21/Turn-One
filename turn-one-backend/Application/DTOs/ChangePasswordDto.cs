namespace Application.DTOs;

/// <summary>Checked by the service, so that every refusal is a sentence for the person who asked.</summary>
public class ChangePasswordDto
{
    public string? CurrentPassword { get; set; }
    public string? NewPassword { get; set; }
    public string? ConfirmPassword { get; set; }
}
