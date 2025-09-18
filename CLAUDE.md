# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

NodeBeat 2.0 is an interactive music creation web application that uses a visual node system (planets and moons) to create music. Users drag nodes on a canvas to create spatial audio compositions with gravity-based connections.

## Essential Commands

```bash
# Development
npm run dev          # Start development server with Vite
npm run build        # Build for production
npm run preview      # Preview production build
```

Note: No testing, linting, or formatting commands are configured in this project.

## Architecture

### Core Systems

1. **AudioEngine** (`src/audio/AudioEngine.js`): Web Audio API management
   - Handles all sound synthesis (oscillators, samples, drums)
   - Manages audio effects (reverb, delay, compression)
   - Implements voice limiting and spatial panning
   - Instrument categories: drum, bass, lead, pad

2. **NodeGraph** (`src/core/Nodes.js`): Visual node system
   - Manages planets (instruments) and moons (notes/drums)
   - Handles gravity-based connections between nodes
   - Implements pulse propagation for triggering sounds
   - State persistence via localStorage

3. **Transport** (`src/core/Scheduler.js`): Timing system
   - BPM management and beat quantization
   - Grid-based timing (1/16, 1/32, triplets)
   - Performance optimization via visibility detection

4. **Renderer** (`src/render/Renderer.js`): Canvas rendering
   - 2D canvas drawing of nodes, connections, pulses
   - User interaction handling (drag, zoom, selection)
   - Volume control panels for planets

### Key Concepts

- **Spatial Audio**: Sound panning based on horizontal node position
- **Gravity System**: Nodes automatically connect based on proximity
- **Pulse System**: Visual pulses travel connections and trigger sounds
- **Quantization**: Musical timing aligned to grid for rhythmic accuracy

### State Management

- Canvas state saved to localStorage automatically
- No external state management library used
- State includes node positions, connections, and audio parameters

## Development Guidelines

### Code Style
- Pure JavaScript with ES6 modules
- No TypeScript or linting configuration
- Follow existing patterns in neighboring files
- Use descriptive function and variable names

### Audio Considerations
- Always use the AudioEngine's voice limiting to prevent performance issues
- Apply compressor/limiter to prevent audio clipping
- Consider spatial positioning when placing nodes

### Canvas Rendering
- Use the Renderer class for all drawing operations
- Handle zoom levels from 0.5x to 3x
- Implement proper cleanup when removing nodes/connections

### User Interface
- Keyboard shortcuts: Q (quantize), +/- (zoom), Delete (remove), Ctrl+N (clear), Ctrl+S (save)
- Provide visual feedback for user actions
- Auto-save state changes to localStorage

### Performance
- Use visibility-based pausing in Transport
- Implement voice limiting in AudioEngine
- Minimize canvas redraws when possible