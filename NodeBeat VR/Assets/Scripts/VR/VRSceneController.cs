using UnityEngine;
using UnityEngine.XR;
using UnityEngine.XR.Management;
using UnityEngine.XR.Interaction.Toolkit;

public class VRSceneController : MonoBehaviour
{
    [Header("Scene Setup")]
    public GameObject xrOrigin;
    public GameObject leftController;
    public GameObject rightController;
    public GameObject mainCamera;

    [Header("VR Environment")]
    public float playAreaSize = 10f;
    public float nodeSpawnRadius = 5f;
    public Color skyColor = new Color(0.1f, 0.1f, 0.2f);

    [Header("Core Systems")]
    public NodeGraph nodeGraph;
    public Transport transport;
    public AudioEngine audioEngine;
    public VRInteractionController interactionController;

    [Header("UI")]
    public GameObject vrMenu;
    public GameObject bpmDisplay;
    public GameObject statusIndicator;

    void Start()
    {
        InitializeVR();
        SetupEnvironment();
        InitializeSystems();
        SetupEventHandlers();
    }

    void Update()
    {
        UpdateVRStatus();
        HandleSystemShortcuts();
    }

    private void InitializeVR()
    {
        // Initialize XR system
        StartCoroutine(InitializeXRCoroutine());
    }

    private System.Collections.IEnumerator InitializeXRCoroutine()
    {
        // Check if XR is initialized
        if (XRGeneralSettings.Instance == null)
        {
            Debug.LogError("XR General Settings not found. Please configure XR in Project Settings.");
            yield break;
        }

        // Initialize XR subsystems
        yield return XRGeneralSettings.Instance.Manager.InitializeLoader();

        if (XRGeneralSettings.Instance.Manager.activeLoader == null)
        {
            Debug.LogError("XR Loader not found. Please ensure XR Plugin Management is properly configured.");
            yield break;
        }

        // Start XR subsystems
        XRGeneralSettings.Instance.Manager.StartSubsystems();

        // Set up play area
        SetupPlayArea();
    }

    private void SetupPlayArea()
    {
        if (xrOrigin == null)
        {
            Debug.LogError("XR Origin not assigned. Please set up XR Origin in the scene.");
            return;
        }

        // Position XR Origin
        xrOrigin.transform.position = Vector3.zero;

        // Configure boundaries (if available)
        var boundarySubsystem = XRGeneralSettings.Instance.Manager.activeLoader.GetLoadedSubsystem<XRBoundarySubsystem>();
        if (boundarySubsystem != null)
        {
            if (boundarySubsystem.TryGetDimensions(out Vector3 dimensions))
            {
                playAreaSize = Mathf.Max(dimensions.x, dimensions.z);
            }
        }
    }

    private void SetupEnvironment()
    {
        // Set up lighting
        SetupLighting();

        // Set up skybox
        SetupSkybox();

        // Set up spatial audio environment
        SetupSpatialAudio();
    }

    private void SetupLighting()
    {
        // Add ambient light
        RenderSettings.ambientLight = new Color(0.3f, 0.3f, 0.4f);
        RenderSettings.ambientIntensity = 0.5f;

        // Add directional light (if not present)
        if (GameObject.Find("Directional Light") == null)
        {
            GameObject lightObj = new GameObject("Directional Light");
            Light light = lightObj.AddComponent<Light>();
            light.type = LightType.Directional;
            light.intensity = 0.8f;
            light.color = new Color(1f, 0.95f, 0.9f);
            light.transform.rotation = Quaternion.Euler(50f, -30f, 0f);
        }
    }

    private void SetupSkybox()
    {
        // Create procedural skybox
        Material skyboxMaterial = new Material(Shader.Find("Skybox/Procedural"));
        skyboxMaterial.SetColor("_Tint", skyColor);
        skyboxMaterial.SetFloat("_Exposure", 1f);
        skyboxMaterial.SetFloat("_Rotation", 0f);
        skyboxMaterial.SetFloat("_AtmosphereThickness", 1f);

        RenderSettings.skybox = skyboxMaterial;
    }

    private void SetupSpatialAudio()
    {
        // Configure spatial audio settings for Wwise
        // This would be expanded based on your Wwise project setup
        Debug.Log("Setting up spatial audio environment");
    }

    private void InitializeSystems()
    {
        // Initialize core systems if not already set
        if (nodeGraph == null)
        {
            nodeGraph = FindObjectOfType<NodeGraph>();
            if (nodeGraph == null)
            {
                GameObject nodeGraphObj = new GameObject("NodeGraph");
                nodeGraph = nodeGraphObj.AddComponent<NodeGraph>();
            }
        }

        if (transport == null)
        {
            transport = FindObjectOfType<Transport>();
            if (transport == null)
            {
                GameObject transportObj = new GameObject("Transport");
                transport = transportObj.AddComponent<Transport>();
            }
        }

        if (audioEngine == null)
        {
            audioEngine = FindObjectOfType<AudioEngine>();
            if (audioEngine == null)
            {
                GameObject audioEngineObj = new GameObject("AudioEngine");
                audioEngine = audioEngineObj.AddComponent<AudioEngine>();
            }
        }

        if (interactionController == null)
        {
            interactionController = FindObjectOfType<VRInteractionController>();
            if (interactionController == null)
            {
                GameObject interactionObj = new GameObject("VRInteractionController");
                interactionController = interactionObj.AddComponent<VRInteractionController>();
            }
        }

        // Connect systems
        interactionController.nodeGraph = nodeGraph;
        interactionController.transport = transport;
        interactionController.audioEngine = audioEngine;

        nodeGraph.audioEngine = audioEngine;
        nodeGraph.transport = transport;

        // Load saved state
        nodeGraph.LoadState();
    }

    private void SetupEventHandlers()
    {
        // Set up beat event handler
        if (transport != null)
        {
            transport.OnBeat.AddListener(OnBeat);
        }

        // Set up VR-specific event handlers
        SetupVRInputHandlers();
    }

    private void SetupVRInputHandlers()
    {
        // This would be expanded based on your input system setup
        // For now, we'll use Unity's input system
    }

    private void OnBeat()
    {
        // Visual feedback for beats
        if (statusIndicator != null)
        {
            StartCoroutine(FlashIndicator());
        }

        // Spawn debug pulse or visual effect
        SpawnBeatEffect();
    }

    private System.Collections.IEnumerator FlashIndicator()
    {
        if (statusIndicator != null)
        {
            Renderer renderer = statusIndicator.GetComponent<Renderer>();
            if (renderer != null)
            {
                Color originalColor = renderer.material.color;
                renderer.material.color = Color.green;
                yield return new WaitForSeconds(0.1f);
                renderer.material.color = originalColor;
            }
        }
    }

    private void SpawnBeatEffect()
    {
        // Create visual beat effect
        GameObject effect = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        effect.transform.localScale = new Vector3(0.1f, 0.1f, 0.1f);
        effect.transform.position = mainCamera.transform.position + mainCamera.transform.forward * 2f;

        // Animate effect
        StartCoroutine(AnimateBeatEffect(effect));
    }

    private System.Collections.IEnumerator AnimateBeatEffect(GameObject effect)
    {
        float duration = 0.5f;
        float elapsed = 0f;

        Vector3 startScale = effect.transform.localScale;
        Vector3 endScale = startScale * 3f;

        while (elapsed < duration)
        {
            elapsed += Time.deltaTime;
            float t = elapsed / duration;
            effect.transform.localScale = Vector3.Lerp(startScale, endScale, t);

            Renderer renderer = effect.GetComponent<Renderer>();
            if (renderer != null)
            {
                Color color = renderer.material.color;
                color.a = 1f - t;
                renderer.material.color = color;
            }

            yield return null;
        }

        Destroy(effect);
    }

    private void UpdateVRStatus()
    {
        // Update BPM display
        if (bpmDisplay != null && transport != null)
        {
            TextMesh bpmText = bpmDisplay.GetComponent<TextMesh>();
            if (bpmText != null)
            {
                bpmText.text = $"BPM: {transport.GetBpm():F0}";
            }
        }

        // Update status indicator
        if (statusIndicator != null && transport != null)
        {
            Renderer renderer = statusIndicator.GetComponent<Renderer>();
            if (renderer != null)
            {
                renderer.material.color = transport.IsPlaying() ? Color.green : Color.red;
            }
        }
    }

    private void HandleSystemShortcuts()
    {
        // Handle system-wide shortcuts
        if (Input.GetKeyDown(KeyCode.R))
        {
            ResetScene();
        }

        if (Input.GetKeyDown(KeyCode.Escape))
        {
            ShowVRMenu();
        }
    }

    private void ResetScene()
    {
        // Reset all nodes
        nodeGraph?.SaveState();

        // Reset transport
        transport?.StopPlayback();
        transport?.SetBpm(100f);

        // Reset audio
        audioEngine?.StopAll();

        Debug.Log("Scene reset");
    }

    private void ShowVRMenu()
    {
        if (vrMenu != null)
        {
            vrMenu.SetActive(!vrMenu.activeSelf);
        }
    }

    // Public methods for external control
    public void CreateInitialNodes()
    {
        // Create some initial nodes for demonstration
        if (nodeGraph != null)
        {
            // Create a central planet
            NodeGraph.Node centerPlanet = nodeGraph.CreateNode(Vector3.zero, "planet", "lead");

            // Create some moons around it
            for (int i = 0; i < 4; i++)
            {
                float angle = (i * 90f) * Mathf.Deg2Rad;
                Vector3 position = new Vector3(
                    Mathf.Cos(angle) * 2f,
                    0f,
                    Mathf.Sin(angle) * 2f
                );
                nodeGraph.CreateNode(position, "moon", "drum");
            }
        }
    }

    public void LoadDemoScene()
    {
        // Load a pre-configured demo scene
        CreateInitialNodes();
        transport?.StartPlayback();
    }

    void OnDestroy()
    {
        // Clean up XR subsystems
        if (XRGeneralSettings.Instance.Manager != null)
        {
            XRGeneralSettings.Instance.Manager.StopSubsystems();
            XRGeneralSettings.Instance.Manager.DeinitializeLoader();
        }
    }
}