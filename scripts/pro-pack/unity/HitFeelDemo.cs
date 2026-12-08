using UnityEngine;

public sealed class HitFeelDemo : MonoBehaviour
{
    public HitFeel feel;
    public Transform target;
    public AudioSource sound;
    Vector3 start;

    void Start() => start = target.position;

    void Update()
    {
        if (!Input.GetMouseButtonDown(0)) return;
        target.position = start;
        feel.Impact(Vector2.right, target.position);
        sound.Play();
    }
}
