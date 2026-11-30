import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// L'empreinte native (`runtimeVersion`) compte chaque fichier que `app.config.ts` importe. Si la configuration lisait
// `fr.ts`, chaque texte de l'app changerait l'empreinte, et une mise à jour à distance n'atteindrait plus les
// binaires installés : c'est arrivé aux builds iOS 32 et Android 26. Les textes natifs vivent à part.
const root = path.join(import.meta.dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");
const imports = (source: string) => [...source.matchAll(/^import\s.*?from\s+"([^"]+)";?$/gm)].map((match) => match[1]);

describe("empreinte native", () => {
  it("la configuration de l'app ne lit, des textes, que les permissions natives", () => {
    const local = imports(read("apps/mobile/app.config.ts")).filter((source) => source!.startsWith("."));
    expect(local).toEqual(["../../packages/i18n/src/native-permissions.ts", "./src/lib/app-variant.ts"]);
  });

  it("les fichiers que la configuration importe n'importent rien d'autre", () => {
    expect(imports(read("packages/i18n/src/native-permissions.ts"))).toEqual([]);
    expect(imports(read("apps/mobile/src/lib/app-variant.ts")).filter((source) => source!.startsWith("."))).toEqual([]);
  });
});
