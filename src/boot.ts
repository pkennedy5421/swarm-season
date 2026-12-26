import { restoreSaveMirror } from "./save";

// main.ts reads the save as soon as it loads, so the app's native save mirror is restored first.
void restoreSaveMirror().finally(() => import("./main"));
