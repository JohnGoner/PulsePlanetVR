using UnityEngine;
using System.Collections.Generic;
using System;

public class NodeGraph : MonoBehaviour
{
    public class Node
    {
        public string id;
        public Vector3 position;
        public bool active;
        public string kind; // "planet" | "moon"
        public string category; // "drum" | "bass" | "lead" | "pad"
        public string voice; // "kick" | "snare" | "hat" for moons
        public int degreeIndex;
        public HashSet<string> edges;
        public float volume;
        public bool muted;
        public GameObject gameObject;

        public Node(string id, Vector3 position, string kind = "planet", string category = "lead")
        {
            this.id = id;
            this.position = position;
            this.active = true;
            this.kind = kind;
            this.category = category;
            this.voice = null;
            this.degreeIndex = 0;
            this.edges = new HashSet<string>();
            this.volume = 1.0f;
            this.muted = false;
            this.gameObject = null;
        }
    }

    public class Pulse
    {
        public string fromId;
        public string toId;
        public float progress;
        public float duration;
        public float speed;
        public float distance;
        public Vector3 fromPos;
        public Vector3 toPos;

        public Pulse(string fromId, string toId, Vector3 fromPos, Vector3 toPos, float speed)
        {
            this.fromId = fromId;
            this.toId = toId;
            this.fromPos = fromPos;
            this.toPos = toPos;
            this.speed = speed;
            this.progress = 0f;

            float dx = toPos.x - fromPos.x;
            float dy = toPos.y - fromPos.y;
            float dz = toPos.z - fromPos.z;
            this.distance = Mathf.Max(1f, Mathf.Sqrt(dx * dx + dy * dy + dz * dz));
            this.duration = distance / speed;
        }
    }

    private Dictionary<string, Node> nodes = new Dictionary<string, Node>();
    private List<Pulse> pulses = new List<Pulse>();
    private int nextId = 1;
    public float gravityDistance = 300f;

    // References to other systems
    public AudioEngine audioEngine;
    public Transport transport;

    void Start()
    {
        // Auto-save setup
        InvokeRepeating(nameof(AutoSave), 5f, 5f);
    }

    void Update()
    {
        // Update pulses
        float deltaTime = Time.deltaTime;
        for (int i = pulses.Count - 1; i >= 0; i--)
        {
            Pulse pulse = pulses[i];
            pulse.progress += deltaTime / pulse.duration;

            if (pulse.progress >= 1f)
            {
                // Pulse arrived
                Node target = GetNode(pulse.toId);
                if (target != null)
                {
                    OnPulseArrived(target, pulse);

                    // Chain reaction
                    foreach (string edgeId in target.edges)
                    {
                        SpawnPulse(target.id, edgeId, pulse.speed);
                    }
                }

                pulses.RemoveAt(i);
            }
        }

        // Update gravity links
        if (transport != null)
        {
            UpdateGravityLinks(transport.secondsPerBar(), 300f);
        }
    }

    public Node CreateNode(Vector3 position, string kind = "planet", string category = "lead")
    {
        string id = "node_" + nextId++;
        Node node = new Node(id, position, kind, category);

        // Create GameObject for visualization
        GameObject nodeObj = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        nodeObj.transform.position = position;
        nodeObj.name = id;

        // Scale based on kind
        if (kind == "moon")
        {
            nodeObj.transform.localScale = new Vector3(0.3f, 0.3f, 0.3f);
        }
        else
        {
            nodeObj.transform.localScale = new Vector3(0.8f, 0.8f, 0.8f);
        }

        node.gameObject = nodeObj;
        nodes[id] = node;

        SaveState();
        return node;
    }

    public void RemoveNode(string id)
    {
        if (nodes.ContainsKey(id))
        {
            Node node = nodes[id];
            if (node.gameObject != null)
            {
                Destroy(node.gameObject);
            }
            nodes.Remove(id);

            // Remove edges pointing to this node
            foreach (Node otherNode in nodes.Values)
            {
                otherNode.edges.Remove(id);
            }

            // Remove pulses involving this node
            pulses.RemoveAll(p => p.fromId == id || p.toId == id);

            SaveState();
        }
    }

    public Node GetNode(string id)
    {
        nodes.TryGetValue(id, out Node node);
        return node;
    }

    public void Connect(string fromId, string toId)
    {
        if (fromId == toId) return;

        Node from = GetNode(fromId);
        Node to = GetNode(toId);

        if (from != null && to != null)
        {
            from.edges.Add(toId);
        }
    }

    public void Disconnect(string fromId, string toId)
    {
        Node from = GetNode(fromId);
        if (from != null)
        {
            from.edges.Remove(toId);
        }
    }

    public void SpawnPulse(string fromId, string toId, float speed = 300f)
    {
        Node from = GetNode(fromId);
        Node to = GetNode(toId);

        if (from != null && to != null)
        {
            Pulse pulse = new Pulse(fromId, toId, from.position, to.position, speed);
            pulses.Add(pulse);
        }
    }

    public void UpdateGravityLinks(float secondsPerBar, float speedPxPerSec)
    {
        List<Node> planets = new List<Node>();
        List<Node> moons = new List<Node>();

        foreach (Node node in nodes.Values)
        {
            if (node.kind == "planet") planets.Add(node);
            else if (node.kind == "moon") moons.Add(node);
        }

        // Clear all edges first
        foreach (Node node in nodes.Values)
        {
            node.edges.Clear();
        }

        // Calculate maximum connection distance
        float secondsPerBeat = secondsPerBar / 4f;
        float maxDist = speedPxPerSec * secondsPerBeat;
        float maxDistSqr = maxDist * maxDist;

        // Create gravity connections
        foreach (Node planet in planets)
        {
            foreach (Node moon in moons)
            {
                float dx = planet.position.x - moon.position.x;
                float dy = planet.position.y - moon.position.y;
                float dz = planet.position.z - moon.position.z;
                float distanceSqr = dx * dx + dy * dy + dz * dz;

                if (distanceSqr <= maxDistSqr)
                {
                    planet.edges.Add(moon.id);
                }
            }
        }
    }

    private void OnPulseArrived(Node node, Pulse pulse)
    {
        if (!node.active || node.muted) return;

        // Calculate pan position based on horizontal position
        float panPosition = Mathf.InverseLerp(-10f, 10f, node.position.x) * 2f - 1f;

        // Play audio based on node type
        if (audioEngine != null)
        {
            if (node.kind == "moon" && !string.IsNullOrEmpty(node.voice))
            {
                // Play drum sound
                audioEngine.PlayDrum(node.voice, Time.time, panPosition);
            }
            else
            {
                // Play tonal sound
                audioEngine.PlayTonal(node.category, node.degreeIndex, Time.time, panPosition, node.volume, node.muted);
            }
        }
    }

    public void SaveState()
    {
        // Implementation for saving state to PlayerPrefs or file
        Debug.Log("Saving NodeGraph state");
    }

    public void LoadState()
    {
        // Implementation for loading state from PlayerPrefs or file
        Debug.Log("Loading NodeGraph state");
    }

    private void AutoSave()
    {
        SaveState();
    }

    // Visual representation of connections (call from Renderer)
    public void DrawConnections()
    {
        foreach (Node node in nodes.Values)
        {
            foreach (string edgeId in node.edges)
            {
                Node targetNode = GetNode(edgeId);
                if (targetNode != null && node.gameObject != null && targetNode.gameObject != null)
                {
                    // Draw line between nodes
                    Debug.DrawLine(node.position, targetNode.position, Color.cyan, 0f);
                }
            }
        }
    }

    // Visual representation of pulses (call from Renderer)
    public void DrawPulses()
    {
        foreach (Pulse pulse in pulses)
        {
            Vector3 currentPos = Vector3.Lerp(pulse.fromPos, pulse.toPos, pulse.progress);
            Debug.DrawRay(currentPos, Vector3.up * 0.2f, Color.yellow, 0f);
        }
    }
}