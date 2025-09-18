using UnityEngine;
using System.Collections.Generic;

// This script requires Wwise integration
// You'll need to add the Wwise Unity integration package

public class AudioEngine : MonoBehaviour
{
    [System.Serializable]
    public class InstrumentConfig
    {
        public string waveform = "sine";
        public int octaveOffset = 0;
        public int degreeOffset = 0;
        public float duration = 0.25f;
        public float velocity = 0.9f;
        public Envelope envelope = new Envelope();
        public FilterConfig filter = new FilterConfig();
        public ReverbConfig reverb = new ReverbConfig();
        public DelayConfig delay = new DelayConfig();
    }

    [System.Serializable]
    public class Envelope
    {
        public float attack = 0.01f;
        public float decay = 0.12f;
        public float sustain = 0.25f;
        public float release = 0.12f;
    }

    [System.Serializable]
    public class FilterConfig
    {
        public string type = "lowpass";
        public float baseFrequency = 1400f;
        public float randomSpread = 1200f;
    }

    [System.Serializable]
    public class ReverbConfig
    {
        public float roomSize = 0.8f;
        public float damping = 0.3f;
        public float wetLevel = 0.4f;
    }

    [System.Serializable]
    public class DelayConfig
    {
        public float time = 0.15f;
        public float feedback = 0.25f;
        public float wetLevel = 0.2f;
    }

    [Header("Audio Settings")]
    public bool isMuted = false;
    public string currentScaleName = "major";
    public float rootFrequency = 261.625565f; // C4

    [Header("Instrument Presets")]
    public InstrumentConfig bassConfig = new InstrumentConfig
    {
        waveform = "sawtooth",
        octaveOffset = -3,
        degreeOffset = -2,
        duration = 0.32f,
        velocity = 0.85f,
        envelope = new Envelope { attack = 0.01f, decay = 0.18f, sustain = 0.18f, release = 0.12f },
        filter = new FilterConfig { type = "lowpass", baseFrequency = 320f, randomSpread = 120f }
    };

    public InstrumentConfig leadConfig = new InstrumentConfig
    {
        waveform = "sine",
        octaveOffset = 0,
        degreeOffset = 0,
        duration = 0.25f,
        velocity = 0.9f,
        envelope = new Envelope { attack = 0.05f, decay = 0.12f, sustain = 0.25f, release = 0.12f },
        filter = new FilterConfig { type = "lowpass", baseFrequency = 1800f, randomSpread = 700f }
    };

    public InstrumentConfig padConfig = new InstrumentConfig
    {
        waveform = "sine",
        octaveOffset = 1,
        degreeOffset = 2,
        duration = 2.5f,
        velocity = 0.45f,
        envelope = new Envelope { attack = 0.25f, decay = 1f, sustain = 0.7f, release = 1.8f },
        filter = new FilterConfig { type = "lowpass", baseFrequency = 1200f, randomSpread = 300f },
        reverb = new ReverbConfig { roomSize = 0.8f, damping = 0.3f, wetLevel = 0.4f },
        delay = new DelayConfig { time = 0.15f, feedback = 0.25f, wetLevel = 0.2f }
    };

    // Voice limiting
    private Dictionary<string, int> maxVoices = new Dictionary<string, int>
    {
        { "bass", 4 },
        { "lead", 6 },
        { "pad", 3 }
    };

    private Dictionary<string, int> activeVoices = new Dictionary<string, int>
    {
        { "bass", 0 },
        { "lead", 0 },
        { "pad", 0 }
    };

    // Wwise event names (to be set in Inspector)
    [Header("Wwise Events")]
    public string kickEvent = "Play_Drum_Kick";
    public string snareEvent = "Play_Drum_Snare";
    public string hatEvent = "Play_Drum_Hat";
    public string bassEvent = "Play_Instrument_Bass";
    public string leadEvent = "Play_Instrument_Lead";
    public string padEvent = "Play_Instrument_Pad";

    // Wwise RTPC names (to be set in Inspector)
    [Header("Wwise RTPCs")]
    public string pitchRtpc = "Pitch";
    public string volumeRtpc = "Volume";
    public string panRtpc = "Pan";
    public string reverbRtpc = "Reverb";
    public string filterRtpc = "Filter";

    void Start()
    {
        // Initialize Wwise (if not already initialized)
        AkSoundEngine.Initialize();
    }

    void Update()
    {
        // Process Wwise audio
        AkSoundEngine.RenderAudio();
    }

    public void SetScale(string scaleName)
    {
        currentScaleName = scaleName;
    }

    private int[] GetScaleSemitoneOffsets()
    {
        switch (currentScaleName)
        {
            case "major":
                return new int[] { 0, 2, 4, 5, 7, 9, 11 };
            case "minor":
                return new int[] { 0, 2, 3, 5, 7, 8, 10 };
            case "chromatic":
                return new int[] { 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12 };
            case "pentatonicMinor":
            default:
                return new int[] { 0, 3, 5, 7, 10 };
        }
    }

    public float FrequencyForDegreeIndex(int degreeIndex, int octaveOffset = 0)
    {
        int[] offsets = GetScaleSemitoneOffsets();
        int index = ((degreeIndex % offsets.Length) + offsets.Length) % offsets.Length;
        int semitone = offsets[index] + octaveOffset * 12;
        return rootFrequency * Mathf.Pow(2f, semitone / 12f);
    }

    public void SetInstrumentConfig(string category, InstrumentConfig config)
    {
        switch (category)
        {
            case "bass":
                bassConfig = config;
                break;
            case "lead":
                leadConfig = config;
                break;
            case "pad":
                padConfig = config;
                break;
        }
    }

    public void PlayDrum(string voice, float when = 0f, float panPosition = 0f)
    {
        if (isMuted) return;

        string eventName = "";
        switch (voice)
        {
            case "kick":
                eventName = kickEvent;
                break;
            case "snare":
                eventName = snareEvent;
                break;
            case "hat":
                eventName = hatEvent;
                break;
            default:
                return;
        }

        // Post Wwise event with spatial parameters
        uint playingId = AkSoundEngine.PostEvent(eventName, gameObject);

        // Set pan position (RTPC)
        AkSoundEngine.SetRTPCValue(panRtpc, panPosition * 100f, gameObject);
    }

    public void PlayTonal(string category, int degreeIndex, float when = 0f, float panPosition = 0f, float nodeVolume = 1.0f, bool nodeMuted = false)
    {
        if (nodeMuted || isMuted) return;

        // Voice limiting
        if (activeVoices.ContainsKey(category) && activeVoices[category] >= maxVoices[category])
            return;

        InstrumentConfig config = GetInstrumentConfig(category);
        if (config == null) return;

        // Calculate final pitch
        int finalDegreeIndex = (degreeIndex + config.degreeOffset) % 7;
        float frequency = FrequencyForDegreeIndex(finalDegreeIndex, config.octaveOffset);

        // Calculate pitch ratio (relative to A4 = 440Hz)
        float pitchRatio = frequency / 440f;

        // Select appropriate Wwise event
        string eventName = GetEventNameForCategory(category);
        if (string.IsNullOrEmpty(eventName)) return;

        // Post Wwise event
        uint playingId = AkSoundEngine.PostEvent(eventName, gameObject);

        // Set RTPCs
        AkSoundEngine.SetRTPCValue(pitchRtpc, pitchRatio * 100f, gameObject);
        AkSoundEngine.SetRTPCValue(volumeRtpc, config.velocity * nodeVolume * 100f, gameObject);
        AkSoundEngine.SetRTPCValue(panRtpc, panPosition * 100f, gameObject);

        // Set filter frequency if applicable
        if (config.filter != null)
        {
            float filterFreq = config.filter.baseFrequency + (Random.value * 2f - 1f) * config.filter.randomSpread;
            AkSoundEngine.SetRTPCValue(filterRtpc, filterFreq, gameObject);
        }

        // Set reverb and delay for pad
        if (category == "pad")
        {
            if (config.reverb != null)
            {
                AkSoundEngine.SetRTPCValue(reverbRtpc, config.reverb.wetLevel * 100f, gameObject);
            }
        }

        // Increment voice counter
        if (activeVoices.ContainsKey(category))
        {
            activeVoices[category]++;
        }

        // Schedule voice release (you might want to use a coroutine for this)
        StartCoroutine(ReleaseVoiceAfterDelay(category, config.duration));
    }

    private System.Collections.IEnumerator ReleaseVoiceAfterDelay(string category, float delay)
    {
        yield return new WaitForSeconds(delay);
        if (activeVoices.ContainsKey(category))
        {
            activeVoices[category] = Mathf.Max(0, activeVoices[category] - 1);
        }
    }

    private InstrumentConfig GetInstrumentConfig(string category)
    {
        switch (category)
        {
            case "bass": return bassConfig;
            case "lead": return leadConfig;
            case "pad": return padConfig;
            default: return leadConfig;
        }
    }

    private string GetEventNameForCategory(string category)
    {
        switch (category)
        {
            case "bass": return bassEvent;
            case "lead": return leadEvent;
            case "pad": return padEvent;
            default: return leadEvent;
        }
    }

    public void StopAll()
    {
        AkSoundEngine.StopAll(gameObject);

        // Reset voice counters
        foreach (string key in activeVoices.Keys)
        {
            activeVoices[key] = 0;
        }
    }

    public void SetMuted(bool muted)
    {
        isMuted = muted;
        if (muted)
        {
            StopAll();
        }
    }

    // For AI-generated audio patches (placeholder)
    public async void ApplyAIPatch(string category, AIAudioPatch patch)
    {
        // This would integrate with AI audio generation systems
        // For now, just update the instrument config
        if (patch.synthParams != null)
        {
            InstrumentConfig newConfig = new InstrumentConfig();
            // Apply AI-generated parameters here
            SetInstrumentConfig(category, newConfig);
        }
    }

    [System.Serializable]
    public class AIAudioPatch
    {
        public string type; // "sample" | "synth"
        public string sampleUrl;
        public int rootMidi = 60;
        public InstrumentConfig synthParams;
    }

    void OnDestroy()
    {
        // Clean up Wwise
        AkSoundEngine.Term();
    }
}