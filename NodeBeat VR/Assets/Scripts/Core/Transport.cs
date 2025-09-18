using UnityEngine;
using System.Collections.Generic;

public class Transport : MonoBehaviour
{
    public class BeatEvent : UnityEngine.Events.UnityEvent { }

    [Header("Timing Settings")]
    public float bpm = 100f;
    public string quantize = "1/16";

    [Header("Events")]
    public BeatEvent OnBeat = new BeatEvent();

    private bool isPlaying = false;
    private float lastTime;
    private float accum;
    private HashSet<System.Action> listeners = new HashSet<System.Action>();

    void Start()
    {
        lastTime = Time.time;
    }

    void Update()
    {
        float deltaTime = Time.deltaTime;
        float now = Time.time;
        float dt = now - lastTime;
        lastTime = now;

        if (!isPlaying) return;

        // Prevent large time jumps (e.g., when returning from background)
        if (dt > 0.2f) dt = 0.2f;

        float secondsPerBeat = 60f / bpm;
        accum += dt;

        int safety = 0;
        while (accum >= secondsPerBeat && safety++ < 8)
        {
            accum -= secondsPerBeat;

            // Trigger beat event
            OnBeat.Invoke();

            // Notify listeners
            foreach (var listener in listeners)
            {
                listener?.Invoke();
            }
        }
    }

    public void SetBpm(float newBpm)
    {
        bpm = Mathf.Max(20f, Mathf.Min(300f, newBpm));
    }

    public void StartPlayback()
    {
        isPlaying = true;
        lastTime = Time.time;
        accum = 0f;
    }

    public void StopPlayback()
    {
        isPlaying = false;
        accum = 0f;
    }

    public void TogglePlayback()
    {
        if (isPlaying)
        {
            StopPlayback();
        }
        else
        {
            StartPlayback();
        }
    }

    public void AddBeatListener(System.Action listener)
    {
        listeners.Add(listener);
    }

    public void RemoveBeatListener(System.Action listener)
    {
        listeners.Remove(listener);
    }

    public float GetSecondsPerBeat()
    {
        return 60f / bpm;
    }

    public float GetSecondsPerBar(int beatsPerBar = 4)
    {
        return GetSecondsPerBeat() * beatsPerBar;
    }

    public float GetSecondsForDivision(string division)
    {
        float spb = GetSecondsPerBeat();

        switch (division)
        {
            case "1/8": return spb / 2f;
            case "1/8T": return spb / 3f;
            case "1/16": return spb / 4f;
            case "1/16T": return spb / 6f;
            case "1/32": return spb / 8f;
            case "1/32T": return spb / 12f;
            default: return 0f; // off
        }
    }

    public float QuantizeTime(float secondsFromNow, string division = null)
    {
        if (string.IsNullOrEmpty(division)) division = quantize;

        float grid = GetSecondsForDivision(division);
        if (grid <= 0f || !float.IsFinite(grid)) return secondsFromNow;

        float beatsFromNow = secondsFromNow / grid;
        float rounded = Mathf.Round(beatsFromNow);
        return rounded * grid;
    }

    public float QuantizeTimeToNearestOf(float secondsFromNow, string[] divisions)
    {
        float best = secondsFromNow;
        float bestErr = Mathf.Infinity;

        foreach (string division in divisions)
        {
            float q = QuantizeTime(secondsFromNow, division);
            float err = Mathf.Abs(q - secondsFromNow);
            if (err < bestErr)
            {
                bestErr = err;
                best = q;
            }
        }

        return best;
    }

    // Visibility management for VR performance
    public void PauseForVisibilityChange()
    {
        // Store current state before pausing
        bool wasPlaying = isPlaying;
        isPlaying = false;
        accum = 0f;
        lastTime = Time.time;
    }

    public void ResumeFromVisibilityChange()
    {
        lastTime = Time.time;
        accum = 0f;
        // Note: You might want to restore previous playing state here
    }

    // Get current beat position
    public float GetCurrentBeat()
    {
        return accum / GetSecondsPerBeat();
    }

    // Get current bar position
    public float GetCurrentBar(int beatsPerBar = 4)
    {
        return GetCurrentBeat() / beatsPerBar;
    }

    // Check if currently playing
    public bool IsPlaying()
    {
        return isPlaying;
    }

    // Get current BPM
    public float GetBpm()
    {
        return bpm;
    }

    // Set quantization division
    public void SetQuantize(string division)
    {
        quantize = division;
    }

    // Get quantization division
    public string GetQuantize()
    {
        return quantize;
    }
}