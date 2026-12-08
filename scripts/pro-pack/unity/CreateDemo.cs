using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

static class CreateDemo
{
    const string Root = "Assets/PixelArtVFX/";

    [MenuItem("Tools/PixelArtVFX/Create Hit Feel Demo")]
    static void Run()
    {
        if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        EditorSceneManager.NewScene(NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);
        Camera camera = Camera.main;
        camera.orthographic = true;
        camera.orthographicSize = 2;
        AssetDatabase.ImportAsset(Root + "prop.png");
        var importer = (TextureImporter)AssetImporter.GetAtPath(Root + "prop.png");
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Single;
        importer.filterMode = FilterMode.Point;
        importer.textureCompression = TextureImporterCompression.Uncompressed;
        importer.SaveAndReimport();

        var target = new GameObject("Target");
        var body = target.AddComponent<Rigidbody2D>();
        body.gravityScale = 0;
        var visual = new GameObject("Visual");
        visual.transform.SetParent(target.transform, false);
        var sprite = visual.AddComponent<SpriteRenderer>();
        sprite.sprite = AssetDatabase.LoadAssetAtPath<Sprite>(Root + "prop.png");

        var host = new GameObject("Hit Feel");
        var effect = host.AddComponent<HitFeel>();
        var sparks = new GameObject("Sparks").AddComponent<ParticleSystem>();
        var main = sparks.main;
        main.playOnAwake = false;
        main.loop = false;
        main.startLifetime = .3f;
        main.startSize = .08f;
        main.startColor = new Color(1, .8f, .25f);
        var fields = new SerializedObject(effect);
        fields.FindProperty("victim").objectReferenceValue = visual.transform;
        fields.FindProperty("victimBody").objectReferenceValue = body;
        fields.FindProperty("cameraTransform").objectReferenceValue = camera.transform;
        fields.FindProperty("victimSprite").objectReferenceValue = sprite;
        fields.FindProperty("sparks").objectReferenceValue = sparks;
        fields.FindProperty("flashShader").objectReferenceValue = AssetDatabase.LoadAssetAtPath<Shader>(Root + "HitFlash.shader");
        fields.ApplyModifiedPropertiesWithoutUndo();
        var demo = host.AddComponent<HitFeelDemo>();
        demo.feel = effect;
        demo.target = target.transform;
        demo.sound = host.AddComponent<AudioSource>();
        demo.sound.clip = AssetDatabase.LoadAssetAtPath<AudioClip>(Root + "hit.wav");
        demo.sound.playOnAwake = false;
        EditorSceneManager.MarkSceneDirty(host.scene);
        Selection.activeGameObject = host;
    }
}
