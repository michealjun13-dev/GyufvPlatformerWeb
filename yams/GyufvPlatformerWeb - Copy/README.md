# Gyufv Platformer — Blazor WebAssembly + Three.js

This is a browser-oriented rewrite of the Unity `GyufvPlatformer` script. It does **not** reference `UnityEngine`. C# owns the game state and movement/level rules; Three.js renders the 3D world in the browser.

## Requirements
- .NET 8 SDK
- A modern browser with WebGL enabled
- Internet access when loading Three.js from jsDelivr (or download Three.js locally and change the import in `wwwroot/game.js`)

## Run locally
Open PowerShell in this folder and run:

```powershell
dotnet restore
dotnet run
```

Open the localhost URL printed by `dotnet run`.

## Publish

```powershell
dotnet publish -c Release
```

The static website output is in `bin/Release/net8.0/publish/wwwroot`. Host that folder on a static web host. For a site hosted under a sub-path, configure the `<base href>` in `wwwroot/index.html` to match the deployment path.

## Controls
- Arrow keys: move
- A / D: rotate camera
- W / S: look up / down
- Space: jump
- X: stronger jump
- Z: slide

## Notes
This is a clean browser rewrite, not a direct Unity runtime port. The original Unity physics callbacks and components have been replaced with a small C# simulation and Three.js meshes. The browser version is a playable starting point; detailed Unity-specific physics/material behavior would need additional tuning.
