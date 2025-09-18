using UnityEngine;
using UnityEngine.UI;
using TMPro;

public class VRUIManager : MonoBehaviour
{
    [Header("UI Panels")]
    public GameObject mainMenuPanel;
    public GameObject nodeCreationPanel;
    public GameObject settingsPanel;
    public GameObject helpPanel;

    [Header("UI Elements")]
    public TextMeshProUGUI bpmText;
    public TextMeshProUGUI scaleText;
    public TextMeshProUGUI statusText;
    public Slider bpmSlider;
    public Dropdown scaleDropdown;
    public Toggle playToggle;

    [Header("VR UI Settings")]
    public float uiDistance = 2f;
    public float uiScale = 0.001f;
    public bool followHead = true;
    public bool faceUser = true;

    [Header("References")]
    public Transform headTransform;
    public Transport transport;
    public AudioEngine audioEngine;
    public VRSceneController sceneController;

    private bool isMenuVisible = false;
    private Vector3 menuOffset = new Vector3(0, 0, 2f);

    void Start()
    {
        InitializeUI();
        SetupEventListeners();
        PositionUI();
    }

    void Update()
    {
        UpdateUIPosition();
        UpdateUIContent();
        HandleInput();
    }

    private void InitializeUI()
    {
        // Initialize all UI panels
        if (mainMenuPanel != null) mainMenuPanel.SetActive(false);
        if (nodeCreationPanel != null) nodeCreationPanel.SetActive(false);
        if (settingsPanel != null) settingsPanel.SetActive(false);
        if (helpPanel != null) helpPanel.SetActive(false);

        // Initialize UI elements
        InitializeBPMControls();
        InitializeScaleControls();
        InitializePlayControls();
    }

    private void InitializeBPMControls()
    {
        if (bpmSlider != null && transport != null)
        {
            bpmSlider.minValue = 20f;
            bpmSlider.maxValue = 200f;
            bpmSlider.value = transport.GetBpm();
            bpmSlider.onValueChanged.AddListener(OnBPMChanged);
        }
    }

    private void InitializeScaleControls()
    {
        if (scaleDropdown != null)
        {
            scaleDropdown.ClearOptions();
            scaleDropdown.AddOptions(new System.Collections.Generic.List<string>
            {
                "major",
                "minor",
                "chromatic",
                "pentatonicMinor"
            });
            scaleDropdown.value = 0;
            scaleDropdown.onValueChanged.AddListener(OnScaleChanged);
        }
    }

    private void InitializePlayControls()
    {
        if (playToggle != null && transport != null)
        {
            playToggle.isOn = transport.IsPlaying();
            playToggle.onValueChanged.AddListener(OnPlayToggleChanged);
        }
    }

    private void SetupEventListeners()
    {
        // Set up transport event listeners
        if (transport != null)
        {
            transport.OnBeat.AddListener(OnBeat);
        }
    }

    private void PositionUI()
    {
        if (headTransform == null)
        {
            headTransform = Camera.main.transform;
        }

        if (mainMenuPanel != null)
        {
            Transform uiTransform = mainMenuPanel.transform;
            uiTransform.localScale = Vector3.one * uiScale;

            if (followHead)
            {
                uiTransform.position = headTransform.position + headTransform.rotation * menuOffset;
            }
            else
            {
                uiTransform.position = headTransform.position + menuOffset;
            }

            if (faceUser)
            {
                uiTransform.rotation = Quaternion.LookRotation(uiTransform.position - headTransform.position);
            }
        }
    }

    private void UpdateUIPosition()
    {
        if (followHead && mainMenuPanel != null)
        {
            Transform uiTransform = mainMenuPanel.transform;
            uiTransform.position = headTransform.position + headTransform.rotation * menuOffset;

            if (faceUser)
            {
                uiTransform.rotation = Quaternion.LookRotation(uiTransform.position - headTransform.position);
            }
        }
    }

    private void UpdateUIContent()
    {
        // Update BPM display
        if (bpmText != null && transport != null)
        {
            bpmText.text = $"BPM: {transport.GetBpm():F0}";
        }

        // Update scale display
        if (scaleText != null && audioEngine != null)
        {
            scaleText.text = $"Scale: {audioEngine.currentScaleName}";
        }

        // Update status display
        if (statusText != null && transport != null)
        {
            statusText.text = transport.IsPlaying() ? "Playing" : "Stopped";
            statusText.color = transport.IsPlaying() ? Color.green : Color.red;
        }
    }

    private void HandleInput()
    {
        // Handle menu toggle
        if (Input.GetKeyDown(KeyCode.M))
        {
            ToggleMainMenu();
        }

        // Handle panel navigation
        if (Input.GetKeyDown(KeyCode.Escape))
        {
            HideAllPanels();
        }
    }

    // UI Event Handlers
    private void OnBPMChanged(float value)
    {
        if (transport != null)
        {
            transport.SetBpm(value);
        }
    }

    private void OnScaleChanged(int index)
    {
        if (audioEngine != null)
        {
            string[] scales = { "major", "minor", "chromatic", "pentatonicMinor" };
            if (index >= 0 && index < scales.Length)
            {
                audioEngine.SetScale(scales[index]);
            }
        }
    }

    private void OnPlayToggleChanged(bool isOn)
    {
        if (transport != null)
        {
            if (isOn)
            {
                transport.StartPlayback();
            }
            else
            {
                transport.StopPlayback();
            }
        }
    }

    private void OnBeat()
    {
        // Visual feedback for beats
        if (statusText != null)
        {
            StartCoroutine(FlashText(statusText));
        }
    }

    private System.Collections.IEnumerator FlashText(TextMeshProUGUI text)
    {
        Color originalColor = text.color;
        text.color = Color.yellow;
        yield return new WaitForSeconds(0.1f);
        text.color = originalColor;
    }

    // Public methods for UI control
    public void ToggleMainMenu()
    {
        isMenuVisible = !isMenuVisible;
        if (mainMenuPanel != null)
        {
            mainMenuPanel.SetActive(isMenuVisible);
        }
    }

    public void ShowNodeCreationPanel()
    {
        HideAllPanels();
        if (nodeCreationPanel != null)
        {
            nodeCreationPanel.SetActive(true);
        }
    }

    public void ShowSettingsPanel()
    {
        HideAllPanels();
        if (settingsPanel != null)
        {
            settingsPanel.SetActive(true);
        }
    }

    public void ShowHelpPanel()
    {
        HideAllPanels();
        if (helpPanel != null)
        {
            helpPanel.SetActive(true);
        }
    }

    public void HideAllPanels()
    {
        if (mainMenuPanel != null) mainMenuPanel.SetActive(false);
        if (nodeCreationPanel != null) nodeCreationPanel.SetActive(false);
        if (settingsPanel != null) settingsPanel.SetActive(false);
        if (helpPanel != null) helpPanel.SetActive(false);
        isMenuVisible = false;
    }

    // Node creation UI methods
    public void CreatePlanet(string category)
    {
        if (sceneController != null)
        {
            // This would be implemented to create a planet at a suitable location
            Debug.Log($"Creating planet with category: {category}");
        }
    }

    public void CreateMoon(string voice)
    {
        if (sceneController != null)
        {
            // This would be implemented to create a moon at a suitable location
            Debug.Log($"Creating moon with voice: {voice}");
        }
    }

    // Settings UI methods
    public void ResetToDefaults()
    {
        if (transport != null)
        {
            transport.SetBpm(100f);
            transport.SetQuantize("1/16");
        }

        if (audioEngine != null)
        {
            audioEngine.SetScale("major");
        }

        if (bpmSlider != null)
        {
            bpmSlider.value = 100f;
        }

        if (scaleDropdown != null)
        {
            scaleDropdown.value = 0;
        }
    }

    public void ClearAllNodes()
    {
        // This would clear all nodes from the scene
        Debug.Log("Clearing all nodes");
    }

    public void LoadDemo()
    {
        if (sceneController != null)
        {
            sceneController.LoadDemoScene();
        }
    }

    public void SaveCurrentSetup()
    {
        // Save current node setup
        Debug.Log("Saving current setup");
    }

    public void LoadSavedSetup()
    {
        // Load saved node setup
        Debug.Log("Loading saved setup");
    }

    // Help system
    public void ShowControlsHelp()
    {
        Debug.Log("Controls Help:\n" +
                 "Trigger: Grab/Release nodes\n" +
                 "Grip: Play/Pause\n" +
                 "Thumbstick: Adjust BPM\n" +
                 "A Button: Create node at pointer\n" +
                 "B Button: Delete selected node\n" +
                 "Menu: Show/hide menu");
    }

    public void ShowTutorial()
    {
        Debug.Log("Tutorial: Welcome to NodeBeat VR!\n" +
                 "1. Use your controller to point and create nodes\n" +
                 "2. Grab nodes to move them around\n" +
                 "3. Nodes connect automatically when close\n" +
                 "4. Use the menu to adjust settings\n" +
                 "5. Experiment and have fun!");
    }

    // VR-specific UI adjustments
    public void AdjustUIDistance(float distance)
    {
        uiDistance = Mathf.Max(0.5f, Mathf.Min(5f, distance));
        menuOffset = new Vector3(0, 0, uiDistance);
        PositionUI();
    }

    public void AdjustUIScale(float scale)
    {
        uiScale = Mathf.Max(0.0005f, Mathf.Min(0.005f, scale));
        if (mainMenuPanel != null)
        {
            mainMenuPanel.transform.localScale = Vector3.one * uiScale;
        }
    }

    public void ToggleFollowHead(bool follow)
    {
        followHead = follow;
    }

    public void ToggleFaceUser(bool face)
    {
        faceUser = face;
    }

    // Voice command integration
    public void ProcessVoiceCommand(string command)
    {
        command = command.ToLower();

        switch (command)
        {
            case "show menu":
            case "menu":
                ToggleMainMenu();
                break;
            case "hide menu":
            case "close menu":
                HideAllPanels();
                break;
            case "play":
                if (transport != null) transport.StartPlayback();
                break;
            case "stop":
                if (transport != null) transport.StopPlayback();
                break;
            case "help":
                ShowHelpPanel();
                break;
            case "clear":
                ClearAllNodes();
                break;
            case "demo":
                LoadDemo();
                break;
        }
    }
}