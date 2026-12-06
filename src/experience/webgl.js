/** True when the browser can draw the 3D journey. Kept out of the 3D bundle so the check is free. */
export function hasWebGL() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
        return false;
    }
}
