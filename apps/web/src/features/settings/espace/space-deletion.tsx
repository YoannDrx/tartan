"use client";

import type { SpaceDeletionPreview } from "@tartan/contracts";
import { m } from "@tartan/i18n";
import { w } from "@tartan/i18n/web";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { deleteSpaceAction } from "../settings.action";
import { onErr } from "../shared";

const t = m.spaceDeletion;

// Supprimer l'espace ouvert, sans supprimer son compte. Le texte dit ce qui part ; le nom de l'espace, recopié,
// confirme. Ensuite, l'accueil ouvre l'espace qui reste (le groupe d'un autre coach), ou l'aiguillage s'il n'y en a
// plus aucun.
export const SpaceDeletion = ({ preview }: { preview: SpaceDeletionPreview }) => {
  const [name, setName] = useState("");
  const router = useRouter();
  const { execute, isPending, result } = useAction(deleteSpaceAction, {
    onSuccess: () => {
      toast.ok(t.done);
      router.replace("/accueil");
    },
    onError: onErr,
  });
  const blocked = preview.coaches > 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-soft">{blocked ? t.otherCoaches : t.hint}</p>
      {blocked ? null : (
        <Dialog
          title={t.confirmTitle(preview.name)}
          description={[
            t.consequences(preview.athletes, preview.sessions),
            preview.subscription ? w.settings.espace.deletionSubscription : null,
          ]
            .filter(Boolean)
            .join(" ")}
          trigger={
            <Button size="sm" variant="danger" className="self-start">
              {t.open}
            </Button>
          }
        >
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              execute({ confirmName: name });
            }}
          >
            <Field label={t.nameLabel} error={result.serverError}>
              {(a) => (
                <Input {...a} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
              )}
            </Field>
            <Button
              type="submit"
              variant="danger"
              feedback="error"
              disabled={isPending || name.trim() !== preview.name.trim()}
            >
              {isPending ? t.deleting : t.confirm}
            </Button>
          </form>
        </Dialog>
      )}
    </div>
  );
};
