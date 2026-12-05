using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[RequireComponent(typeof(PickableItem))]
public class StencilData : MonoBehaviour
{
    public enum PatternType { None, Cloud, Bamboo, Mountain, Floral, Geometric }

    [Header("印花属性")]
    public PatternType patternType;

    [Header("涂泥进度")]
    public int mudCoatCount = 0;
    public int maxCoatCount = 4;
    public bool isMudded = false;

    [Header("动画设置")]
    [Tooltip("刷单层横条泥巴时，从左到右完全展开的耗时（秒）")]
    public float smearDuration = 0.35f;

    [Header("横条泥巴设置 (必须严格按照【从上到下】的顺序拖入4个横条物体)")]
    [Tooltip("按从上到下的物理顺序，把那4道横向的泥巴物体依次拖进这里")]
    public GameObject[] mudRows = new GameObject[4];
    public Color runtimeMudColor = new Color(0.03f, 0.025f, 0.02f, 1f);

    private Vector3[] originalScales = new Vector3[0];
    private Coroutine activeSmearRoutine;
    private bool mudRowsInitialized = false;
    private Material runtimeMudMaterial;

    void Start()
    {
        EnsureMudRowsInitialized(true);
    }

    public void ConfigureFallback(PatternType fallbackPattern)
    {
        if (patternType == PatternType.None) patternType = fallbackPattern;
        EnsureMudRowsInitialized(true);
    }

    void EnsureMudRowsInitialized(bool hideRows)
    {
        if (mudRowsInitialized) return;

        if (mudRows == null || mudRows.Length == 0 || MissingMudRows())
        {
            GameObject[] detectedRows = AutoDetectMudRows();
            if (detectedRows.Length > 0) mudRows = detectedRows;
        }

        if (mudRows == null) mudRows = new GameObject[0];
        originalScales = new Vector3[mudRows.Length];

        for (int i = 0; i < mudRows.Length; i++)
        {
            if (mudRows[i] != null)
            {
                originalScales[i] = mudRows[i].transform.localScale;
                if (hideRows && mudCoatCount <= i)
                {
                    mudRows[i].transform.localScale = new Vector3(0f, originalScales[i].y, originalScales[i].z);
                }
                mudRows[i].SetActive(true);
            }
        }

        mudRowsInitialized = true;
    }

    bool MissingMudRows()
    {
        if (mudRows == null || mudRows.Length < maxCoatCount) return true;
        for (int i = 0; i < maxCoatCount; i++)
        {
            if (mudRows[i] == null) return true;
        }
        return false;
    }

    GameObject[] AutoDetectMudRows()
    {
        List<GameObject> pivots = new List<GameObject>();
        List<GameObject> mudObjects = new List<GameObject>();
        Transform[] children = GetComponentsInChildren<Transform>(true);

        foreach (Transform child in children)
        {
            if (child == transform) continue;
            string childName = child.gameObject.name.ToLowerInvariant();
            if (childName.Contains("pivot_segment")) pivots.Add(child.gameObject);
            else if (childName.StartsWith("mud") || childName.Contains("_mud") || childName.Contains("black_mud")) mudObjects.Add(child.gameObject);
        }

        List<GameObject> source = pivots.Count >= maxCoatCount ? pivots : mudObjects;
        if (source.Count == 0)
        {
            source = CreateRuntimeMudRows();
        }
        source.Sort((a, b) => string.Compare(a.name, b.name, StringComparison.OrdinalIgnoreCase));
        if (source.Count > maxCoatCount) source = source.GetRange(0, maxCoatCount);
        return source.ToArray();
    }

    List<GameObject> CreateRuntimeMudRows()
    {
        if (runtimeMudMaterial == null)
        {
            runtimeMudMaterial = new Material(Shader.Find("Standard"));
            runtimeMudMaterial.color = runtimeMudColor;
            runtimeMudMaterial.SetFloat("_Glossiness", 0.45f);
        }

        List<GameObject> rows = new List<GameObject>();
        float spacing = 0.065f;
        float startZ = spacing * 1.5f;
        for (int i = 0; i < maxCoatCount; i++)
        {
            GameObject row = GameObject.CreatePrimitive(PrimitiveType.Cube);
            row.name = $"Pivot_Segment_Runtime_{i + 1}";
            row.transform.SetParent(transform, false);
            row.transform.localPosition = new Vector3(0f, 0.022f + i * 0.001f, startZ - i * spacing);
            row.transform.localRotation = Quaternion.identity;
            row.transform.localScale = new Vector3(0.46f, 0.018f, 0.075f);

            Collider collider = row.GetComponent<Collider>();
            if (collider != null) Destroy(collider);

            Renderer renderer = row.GetComponent<Renderer>();
            if (renderer != null) renderer.material = runtimeMudMaterial;
            rows.Add(row);
        }
        return rows;
    }

    public void ResetMudPattern()
    {
        EnsureMudRowsInitialized(true);
        mudCoatCount = 0;
        isMudded = false;
        if (activeSmearRoutine != null) StopCoroutine(activeSmearRoutine);
        activeSmearRoutine = null;

        for (int i = 0; i < mudRows.Length; i++)
        {
            if (mudRows[i] == null) continue;
            Vector3 targetScale = i < originalScales.Length ? originalScales[i] : mudRows[i].transform.localScale;
            mudRows[i].transform.localScale = new Vector3(0f, targetScale.y, targetScale.z);
            mudRows[i].SetActive(true);
        }
    }

    public void ApplyMudChunk()
    {
        if (isMudded) return;
        EnsureMudRowsInitialized(false);

        int currentRowIndex = mudCoatCount;
        mudCoatCount++;
        WorkshopBridge.SendParam("wu_apply_count", mudCoatCount);

        if (mudCoatCount >= maxCoatCount)
        {
            isMudded = true;
            Debug.Log($"<color=magenta>【过乌完成】{patternType} 印花板已被4道横向黑泥完全刷满！</color>");
        }

        if (currentRowIndex < mudRows.Length && currentRowIndex < originalScales.Length && mudRows[currentRowIndex] != null)
        {
            if (activeSmearRoutine != null) StopCoroutine(activeSmearRoutine);
            activeSmearRoutine = StartCoroutine(SmoothRowGrow(currentRowIndex));
        }
    }

    IEnumerator SmoothRowGrow(int index)
    {
        if (index < 0 || index >= mudRows.Length || index >= originalScales.Length) yield break;

        GameObject row = mudRows[index];
        if (row == null) yield break;

        Vector3 targetScale = originalScales[index];
        Vector3 startScale = new Vector3(0f, targetScale.y, targetScale.z);

        float timeElapsed = 0f;
        while (timeElapsed < smearDuration)
        {
            timeElapsed += Time.deltaTime;
            float t = timeElapsed / smearDuration;
            row.transform.localScale = Vector3.Lerp(startScale, targetScale, t);
            yield return null;
        }

        row.transform.localScale = targetScale;
    }
}
