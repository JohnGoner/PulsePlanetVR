using UnityEngine;
using UnityEngine.XR;
using UnityEngine.XR.Interaction.Toolkit;

public class VRInteractionController : MonoBehaviour
{
    [Header("VR Setup")]
    public XRController leftController;
    public XRController rightController;
    public XRRayInteractor rayInteractor;
    public XRDirectInteractor directInteractor;

    [Header("Node Creation")]
    public GameObject planetPrefab;
    public GameObject moonPrefab;
    public float creationDistance = 2f;

    [Header("Interaction Settings")]
    public float grabForce = 10f;
    public float rotationSensitivity = 1f;

    [Header("References")]
    public NodeGraph nodeGraph;
    public Transport transport;
    public AudioEngine audioEngine;

    // State tracking
    private GameObject selectedNode = null;
    private bool isGrabbing = false;
    private Vector3 grabOffset;

    void Start()
    {
        // Setup input actions
        SetupInputActions();
    }

    void Update()
    {
        HandleControllerInput();
        HandleNodeInteraction();
    }

    private void SetupInputActions()
    {
        // This would be set up in the Unity Input System
        // For now, we'll use basic controller input
    }

    private void HandleControllerInput()
    {
        // Check for trigger press (grab/release)
        if (rightController != null)
        {
            bool triggerPressed = IsTriggerPressed(rightController);
            if (triggerPressed && !isGrabbing)
            {
                StartGrab();
            }
            else if (!triggerPressed && isGrabbing)
            {
                EndGrab();
            }
        }

        // Check for button presses
        if (IsButtonPressed(leftController, XRCommonButtonTypes.MenuButton))
        {
            ToggleMenu();
        }

        if (IsButtonPressed(rightController, XRCommonButtonTypes.PrimaryButton))
        {
            CreateNodeAtPointer();
        }

        // Handle grip button for play/pause
        if (IsGripPressed(leftController))
        {
            transport?.TogglePlayback();
        }

        // Handle thumbstick for BPM control
        Vector2 thumbstick = GetThumbstickValue(rightController);
        if (thumbstick.y != 0)
        {
            float newBpm = transport.GetBpm() + thumbstick.y * 2f;
            transport.SetBpm(newBpm);
        }
    }

    private void HandleNodeInteraction()
    {
        // Raycast to find nodes
        if (rayInteractor != null)
        {
            RaycastHit hit;
            if (rayInteractor.TryGetCurrent3DRaycastHit(out hit))
            {
                GameObject hitObject = hit.collider.gameObject;
                NodeGraph.Node node = nodeGraph?.GetNode(hitObject.name);

                if (node != null)
                {
                    // Highlight node on hover
                    HighlightNode(hitObject);

                    // Handle selection
                    if (IsTriggerPressed(rightController) && !isGrabbing)
                    {
                        SelectNode(hitObject);
                    }
                }
            }
        }

        // Handle node dragging
        if (isGrabbing && selectedNode != null)
        {
            DragNode();
        }
    }

    private void StartGrab()
    {
        RaycastHit hit;
        if (rayInteractor != null && rayInteractor.TryGetCurrent3DRaycastHit(out hit))
        {
            GameObject hitObject = hit.collider.gameObject;
            NodeGraph.Node node = nodeGraph?.GetNode(hitObject.name);

            if (node != null)
            {
                selectedNode = hitObject;
                isGrabbing = true;
                grabOffset = hit.point - hitObject.transform.position;

                // Add physics component for grabbing
                Rigidbody rb = hitObject.GetComponent<Rigidbody>();
                if (rb == null)
                {
                    rb = hitObject.AddComponent<Rigidbody>();
                }
                rb.useGravity = false;
                rb.drag = 10f;
            }
        }
    }

    private void EndGrab()
    {
        if (selectedNode != null)
        {
            // Remove physics component
            Rigidbody rb = selectedNode.GetComponent<Rigidbody>();
            if (rb != null)
            {
                Destroy(rb);
            }

            // Update node position in graph
            NodeGraph.Node node = nodeGraph?.GetNode(selectedNode.name);
            if (node != null)
            {
                node.position = selectedNode.transform.position;
                nodeGraph?.SaveState();
            }

            selectedNode = null;
        }
        isGrabbing = false;
    }

    private void DragNode()
    {
        if (selectedNode != null && rightController != null)
        {
            // Get controller position and rotation
            Vector3 controllerPosition = rightController.transform.position;
            Quaternion controllerRotation = rightController.transform.rotation;

            // Calculate target position
            Vector3 targetPosition = controllerPosition + controllerRotation * grabOffset;

            // Update node position
            selectedNode.transform.position = targetPosition;

            // Update physics
            Rigidbody rb = selectedNode.GetComponent<Rigidbody>();
            if (rb != null)
            {
                rb.velocity = (targetPosition - rb.position) * grabForce;
            }
        }
    }

    private void CreateNodeAtPointer()
    {
        if (rayInteractor != null)
        {
            RaycastHit hit;
            if (rayInteractor.TryGetCurrent3DRaycastHit(out hit))
            {
                Vector3 creationPoint = hit.point;

                // Determine node type based on hand gesture or modifier
                bool createMoon = IsSecondaryButtonPressed(rightController);
                string nodeType = createMoon ? "moon" : "planet";
                string category = "lead"; // Default, could be based on selection

                // Create node
                NodeGraph.Node newNode = nodeGraph?.CreateNode(creationPoint, nodeType, category);

                if (newNode != null)
                {
                    // Play creation sound
                    audioEngine?.PlayDrum("hat", Time.time);
                }
            }
        }
    }

    private void SelectNode(GameObject nodeObject)
    {
        // Deselect previous
        if (selectedNode != null)
        {
            DeselectNode(selectedNode);
        }

        selectedNode = nodeObject;
        HighlightNode(nodeObject);

        // Play selection sound
        audioEngine?.PlayDrum("snare", Time.time);
    }

    private void DeselectNode(GameObject nodeObject)
    {
        // Remove highlight
        Renderer renderer = nodeObject.GetComponent<Renderer>();
        if (renderer != null)
        {
            renderer.material.color = Color.white;
        }
    }

    private void HighlightNode(GameObject nodeObject)
    {
        Renderer renderer = nodeObject.GetComponent<Renderer>();
        if (renderer != null)
        {
            renderer.material.color = Color.yellow;
        }
    }

    private void ToggleMenu()
    {
        // Show/hide VR menu
        Debug.Log("Toggle VR Menu");
    }

    private bool IsTriggerPressed(XRController controller)
    {
        return controller.inputDevice.TryGetFeatureValue(CommonUsages.triggerButton, out bool value) && value;
    }

    private bool IsGripPressed(XRController controller)
    {
        return controller.inputDevice.TryGetFeatureValue(CommonUsages.gripButton, out bool value) && value;
    }

    private bool IsButtonPressed(XRController controller, XRCommonButtonTypes buttonType)
    {
        // This would need to be implemented based on your input setup
        return false;
    }

    private bool IsSecondaryButtonPressed(XRController controller)
    {
        return controller.inputDevice.TryGetFeatureValue(CommonUsages.secondaryButton, out bool value) && value;
    }

    private Vector2 GetThumbstickValue(XRController controller)
    {
        if (controller.inputDevice.TryGetFeatureValue(CommonUsages.primary2DAxis, out Vector2 value))
        {
            return value;
        }
        return Vector2.zero;
    }

    // Public methods for UI integration
    public void SetPlanetCategory(string category)
    {
        // Set the category for the next planet to be created
    }

    public void SetMoonVoice(string voice)
    {
        // Set the voice type for the next moon to be created
    }

    public void DeleteSelectedNode()
    {
        if (selectedNode != null)
        {
            nodeGraph?.RemoveNode(selectedNode.name);
            selectedNode = null;
            audioEngine?.PlayDrum("kick", Time.time);
        }
    }

    public void ConnectSelectedNodes()
    {
        // Implementation for connecting two selected nodes
    }

    // Voice command handlers (for Vision Pro or similar)
    public void HandleVoiceCommand(string command)
    {
        switch (command.ToLower())
        {
            case "play":
                transport?.StartPlayback();
                break;
            case "stop":
                transport?.StopPlayback();
                break;
            case "clear":
                // Clear all nodes
                break;
            case "faster":
                transport?.SetBpm(transport.GetBpm() + 10);
                break;
            case "slower":
                transport?.SetBpm(Mathf.Max(20, transport.GetBpm() - 10));
                break;
        }
    }
}