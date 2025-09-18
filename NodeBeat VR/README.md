# NodeBeat VR - Unity Project

This is the Unity implementation of NodeBeat 2.0 for VR platforms (Meta Quest and Apple Vision Pro).

## Project Setup

### Prerequisites
- Unity 2022.3 LTS or later
- Wwise Unity integration
- Meta XR SDK for Quest support
- Apple visionOS SDK for Vision Pro support

### Initial Setup
1. Open Unity Hub and create a new 3D project
2. Copy the contents of this folder to your Unity project's Assets folder
3. Install required packages:
   - XR Plugin Management
   - XR Interaction Toolkit
   - Wwise Unity Integration

### Package Installation
```bash
# Install via Unity Package Manager
# Open Unity Package Manager (Window > Package Manager)
# Install:
# - XR Plugin Management
# - XR Interaction Toolkit
# - TextMeshPro
```

## Project Structure

```
Assets/
├── Scripts/
│   ├── Audio/           # Wwise audio integration
│   │   └── AudioEngine.cs
│   ├── Core/            # Core game systems
│   │   ├── NodeGraph.cs
│   │   └── Transport.cs
│   ├── VR/              # VR-specific components
│   │   ├── VRInteractionController.cs
│   │   ├── VRSceneController.cs
│   │   └── VRUIManager.cs
│   └── UI/              # VR UI components
├── Materials/           # Visual materials
├── Models/              # 3D models
├── Textures/            # Textures and sprites
├── Scenes/              # Unity scenes
└── Plugins/Wwise/       # Wwise integration files
```

## Core Systems

### Audio System (AudioEngine.cs)
- Integrates with Wwise for professional audio
- Supports both sample-based and synthesized audio
- Implements voice limiting to prevent audio clipping
- Features spatial audio positioning in 3D space

### Node System (NodeGraph.cs)
- Manages planets (instruments) and moons (notes/drums)
- Implements gravity-based connections between nodes
- Handles pulse propagation for triggering sounds
- Includes auto-save functionality

### Transport System (Transport.cs)
- Manages timing and BPM control
- Supports quantization for rhythmic accuracy
- Provides beat events for synchronization
- Handles visibility-based pausing for performance

### VR Integration (VR Scripts)
- **VRInteractionController**: Handles VR input and node manipulation
- **VRSceneController**: Manages VR scene setup and system initialization
- **VRUIManager**: Provides VR-friendly user interface

## Platform Configuration

### Meta Quest Setup
1. Install Meta XR SDK
2. Set build target to Android
3. Configure Android player settings
4. Set XR plugin to Oculus in Project Settings

### Apple Vision Pro Setup
1. Install Apple visionOS SDK
2. Set build target to visionOS
3. Configure visionOS player settings
4. Set XR plugin to OpenXR in Project Settings

## Wwise Integration

### Setting Up Wwise
1. Install Wwise on your development machine
2. Install Wwise Unity Integration
3. Create a Wwise project for NodeBeat VR
4. Set up sound banks and events:
   - Drum events: `Play_Drum_Kick`, `Play_Drum_Snare`, `Play_Drum_Hat`
   - Instrument events: `Play_Instrument_Bass`, `Play_Instrument_Lead`, `Play_Instrument_Pad`
   - RTPCs: `Pitch`, `Volume`, `Pan`, `Reverb`, `Filter`

### Audio Event Configuration
- Create events for each instrument type
- Set up spatial audio settings
- Configure RTPCs for real-time parameter control
- Create appropriate sound banks for each platform

## Development Workflow

### Scene Setup
1. Create a new scene
2. Add XR Origin (VR) object
3. Add the main script components:
   - VRSceneController
   - NodeGraph
   - Transport
   - AudioEngine
   - VRInteractionController
   - VRUIManager

### Testing
1. Test in Unity Editor with XR simulation
2. Build and deploy to target VR headset
3. Test VR interactions and audio performance
4. Optimize for target platform

### Performance Optimization
- Use object pooling for pulse effects
- Implement LOD for distant nodes
- Optimize audio voice management
- Target 90 FPS for comfortable VR experience

## Controls

### VR Controller Input
- **Trigger**: Grab/release nodes
- **Grip**: Play/pause transport
- **Thumbstick**: Adjust BPM
- **A Button**: Create node at pointer
- **B Button**: Delete selected node
- **Menu Button**: Show/hide VR menu

### Voice Commands (Vision Pro)
- "Play": Start playback
- "Stop": Stop playback
- "Faster": Increase BPM
- "Slower": Decrease BPM
- "Clear": Clear all nodes
- "Menu": Show/hide menu

## Known Issues and Limitations

### Current Limitations
- Wwise integration requires manual setup
- VR SDK configuration varies by platform
- Performance optimization needed for complex scenes
- No cross-play between Quest and Vision Pro

### Future Enhancements
- Multi-user collaboration
- Advanced AI audio generation
- Haptic feedback integration
- Motion capture support

## Contributing

1. Fork the repository
2. Create a feature branch
3. Implement your changes
4. Test on target platforms
5. Submit a pull request

## License

This project is based on NodeBeat 2.0 and follows the same license terms.