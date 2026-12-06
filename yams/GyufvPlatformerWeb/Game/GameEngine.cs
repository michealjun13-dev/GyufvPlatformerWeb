using Microsoft.JSInterop;

namespace GyufvPlatformerWeb.Game;

public sealed class InputFrame
{
    public bool Left { get; set; }
    public bool Right { get; set; }
    public bool Forward { get; set; }
    public bool Back { get; set; }
    public bool TurnLeft { get; set; }
    public bool TurnRight { get; set; }
    public bool LookUp { get; set; }
    public bool LookDown { get; set; }
    public bool Slide { get; set; }
    public bool JumpPressed { get; set; }
    public bool LongJumpPressed { get; set; }
}

public sealed class PlatformState
{
    public int Index { get; set; }
    public float X { get; set; }
    public float Z { get; set; }
}

public sealed class GameSnapshot
{
    public float PlayerX { get; set; }
    public float PlayerY { get; set; }
    public float PlayerZ { get; set; }
    public float Yaw { get; set; }
    public float Pitch { get; set; }
    public bool Sliding { get; set; }
    public int Level { get; set; }
    public int World { get; set; }
    public string WorldName { get; set; } = "Arcade";
    public string Status { get; set; } = "Reach the finish gate!";
    public bool LevelChanged { get; set; }
    public List<PlatformState> Platforms { get; set; } = new();
}

/// <summary>Browser-safe game simulation. Rendering is handled by Three.js in wwwroot/game.js.</summary>
public sealed class GameEngine
{
    private static readonly string[] WorldNames =
        { "Arcade", "The Road", "Jungle", "Lava", "Ice", "Space", "Candy", "Sky" };

    private int _level = 1;
    private float _x, _y = 1.05f, _z;
    private float _verticalVelocity;
    private float _yaw;
    private float _pitch = 14f;
    private bool _grounded = true;
    private bool _wasJumpDown;
    private bool _sliding;
    private float _elapsed;
    private string _status = "Reach the finish gate!";
    private bool _levelChanged = true;

    [JSInvokable]
    public GameSnapshot Step(InputFrame input, float deltaTime)
    {
        var dt = Math.Clamp(deltaTime, 0f, 0.05f);
        _levelChanged = false;
        _sliding = input.Slide;
        _elapsed += dt;

        _yaw += (input.TurnRight ? 100f : 0f) * dt;
        _yaw -= (input.TurnLeft ? 100f : 0f) * dt;
        _pitch += (input.LookUp ? 70f : 0f) * dt;
        _pitch -= (input.LookDown ? 70f : 0f) * dt;
        _pitch = Math.Clamp(_pitch, -5f, 60f);

        var moveX = (input.Right ? 1f : 0f) - (input.Left ? 1f : 0f);
        var moveZ = (input.Forward ? 1f : 0f) - (input.Back ? 1f : 0f);
        var length = MathF.Sqrt(moveX * moveX + moveZ * moveZ);
        if (length > 0.001f) { moveX /= length; moveZ /= length; }
        var radians = _yaw * MathF.PI / 180f;
        var worldX = moveX * MathF.Cos(radians) + moveZ * MathF.Sin(radians);
        var worldZ = -moveX * MathF.Sin(radians) + moveZ * MathF.Cos(radians);
        var speed = input.Slide ? 12f : 8f;
        _x += worldX * speed * dt;
        _z += worldZ * speed * dt;

        if (_grounded && (input.JumpPressed || input.LongJumpPressed) && !_wasJumpDown)
        {
            _verticalVelocity = input.LongJumpPressed ? 12f : 8f;
            _grounded = false;
        }
        _wasJumpDown = input.JumpPressed || input.LongJumpPressed;

        var previousFeet = _y - 1f;
        _verticalVelocity -= 22f * dt;
        _y += _verticalVelocity * dt;
        var platforms = GetPlatforms();
        _grounded = false;

        if (_verticalVelocity <= 0f)
        {
            // Main path sections.
            for (var i = 0; i < 10; i++)
            {
                var centerZ = i * 12f;
                if (MathF.Abs(_x) <= 4f && MathF.Abs(_z - centerZ) <= 4f)
                    LandOn(0f, previousFeet);
            }
            // Moving platforms.
            foreach (var p in platforms)
                if (MathF.Abs(_x - p.X) <= 2.05f && MathF.Abs(_z - p.Z) <= 2.05f)
                    LandOn(0.1f, previousFeet);
            // Finish platform.
            if (MathF.Abs(_x) <= 6f && MathF.Abs(_z - 120f) <= 5f)
                LandOn(0f, previousFeet);
        }

        // Laser beams are placed on selected path sections.
        for (var i = 1; i < 9; i++)
        {
            if ((i + _level) % 3 != 0) continue;
            var laserZ = i * 12f + 2f;
            if (MathF.Abs(_z - laserZ) < 0.42f && MathF.Abs(_x) < 3.9f && _y < 2.1f)
            {
                _status = "Ouch! Try that jump again.";
                ResetPlayer();
                break;
            }
        }

        if (_y < -15f) ResetPlayer();
        if (_z >= 117f && _z <= 126f && MathF.Abs(_x) <= 6f)
        {
            _level = _level >= 140 ? 1 : _level + 1;
            ResetPlayer();
            _status = "Level complete! Keep going!";
            _levelChanged = true;
        }

        return Snapshot(platforms);
    }

    private void LandOn(float platformTop, float previousFeet)
    {
        var feet = _y - 1f;
        if (feet <= platformTop + 0.12f && previousFeet >= platformTop - 0.25f)
        {
            _y = platformTop + 1f;
            _verticalVelocity = 0f;
            _grounded = true;
        }
    }

    private List<PlatformState> GetPlatforms()
    {
        var list = new List<PlatformState>(9);
        for (var i = 0; i < 9; i++)
        {
            var speed = 1.4f + (_level % 4) * 0.2f;
            var direction = i % 2 == 0 ? 1f : -1f;
            var x = MathF.Sin(_elapsed * speed) * 2.5f * direction;
            list.Add(new PlatformState { Index = i, X = x, Z = i * 12f + 6f });
        }
        return list;
    }

    private GameSnapshot Snapshot(List<PlatformState>? platforms = null) => new()
    {
        PlayerX = _x, PlayerY = _y, PlayerZ = _z,
        Yaw = _yaw, Pitch = _pitch, Sliding = false,
        Level = _level, World = (_level - 1) % WorldNames.Length,
        WorldName = WorldNames[(_level - 1) % WorldNames.Length],
        Status = _status, Sliding = _sliding, LevelChanged = _levelChanged,
        Platforms = platforms ?? GetPlatforms()
    };

    private void ResetPlayer()
    {
        _x = 0f; _y = 1.05f; _z = 0f; _verticalVelocity = 0f; _grounded = true;
    }
}
