import { execSync } from "child_process";
import { platform } from "os";

/**
 * Refresh PATH environment variable on Windows by reading from registry
 * This is useful after installing FFmpeg via winget when PATH hasn't been refreshed
 */
function refreshPathOnWindows(): void {
  if (platform() !== "win32") {
    return; // Only needed on Windows
  }

  try {
    // Read PATH from registry (user and system)
    const userPath = execSync(
      'reg query "HKCU\\Environment" /v PATH',
      { encoding: "utf-8", stdio: "pipe" }
    ).match(/PATH\s+REG_EXPAND_SZ\s+(.+)/)?.[1];

    const systemPath = execSync(
      'reg query "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment" /v PATH',
      { encoding: "utf-8", stdio: "pipe" }
    ).match(/PATH\s+REG_EXPAND_SZ\s+(.+)/)?.[1];

    // Combine paths
    const paths: string[] = [];
    if (userPath) {
      paths.push(...userPath.split(";").filter((p) => p.trim()));
    }
    if (systemPath) {
      paths.push(...systemPath.split(";").filter((p) => p.trim()));
    }

    // Update process.env.PATH
    const currentPath = process.env.PATH || "";
    const newPath = [...new Set([...paths, ...currentPath.split(";")])].join(";");
    process.env.PATH = newPath;
  } catch (error) {
    // If registry read fails, silently continue - PATH might still work
    // This is not critical, just a best-effort attempt
  }
}

export function checkFfmpegAvailability(): void {
  // Try to refresh PATH on Windows first
  if (platform() === "win32") {
    refreshPathOnWindows();
  }

  try {
    const ffmpegVersion = execSync("ffmpeg -version", { encoding: "utf-8", stdio: "pipe" });
    const versionMatch = ffmpegVersion.match(/ffmpeg version ([^\s]+)/);
    if (versionMatch) {
      console.log(`✓ FFmpeg found: ${versionMatch[1]}`);
    } else {
      console.log("✓ FFmpeg found");
    }
  } catch (error) {
    const installInstructions =
      platform() === "win32"
        ? "  Windows: winget install ffmpeg (then restart terminal or refresh PATH)"
        : platform() === "darwin"
        ? "  macOS: brew install ffmpeg"
        : "  Linux: apt-get install ffmpeg or yum install ffmpeg";
    
    throw new Error(
      "FFmpeg not found in PATH. Please install FFmpeg:\n" +
      installInstructions +
      "\n\nIf you just installed FFmpeg, try:\n" +
      "  - Restarting your terminal\n" +
      "  - Refreshing PATH: $env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')"
    );
  }

  try {
    const ffprobeVersion = execSync("ffprobe -version", { encoding: "utf-8", stdio: "pipe" });
    const versionMatch = ffprobeVersion.match(/ffprobe version ([^\s]+)/);
    if (versionMatch) {
      console.log(`✓ FFprobe found: ${versionMatch[1]}`);
    } else {
      console.log("✓ FFprobe found");
    }
  } catch (error) {
    const installInstructions =
      platform() === "win32"
        ? "  Windows: winget install ffmpeg (then restart terminal or refresh PATH)"
        : platform() === "darwin"
        ? "  macOS: brew install ffmpeg"
        : "  Linux: apt-get install ffmpeg or yum install ffmpeg";
    
    throw new Error(
      "FFprobe not found in PATH. Please install FFmpeg (FFprobe is included):\n" +
      installInstructions +
      "\n\nIf you just installed FFmpeg, try:\n" +
      "  - Restarting your terminal\n" +
      "  - Refreshing PATH: $env:Path = [System.Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [System.Environment]::GetEnvironmentVariable('Path','User')"
    );
  }
}

export function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 1000);
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(3, "0")}`;
  }
  return `${minutes}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(3, "0")}`;
}
