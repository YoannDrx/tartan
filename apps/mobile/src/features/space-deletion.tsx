import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@tartan/api-client";
import { m } from "@tartan/i18n";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { api } from "../lib/api";
import { useSpaceStore } from "../lib/space-store";
import { Button, Field, SectionTitle, T } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import { space } from "../ui/theme";

const t = m.spaceDeletion;

// Le propriétaire supprime l'espace ouvert, sans supprimer son compte : un coach qui a rejoint le groupe d'un autre
// coach y garde sa place. Le nom de l'espace, recopié, confirme. Rien sur l'abonnement : aucune offre payante n'est
// mentionnée dans l'app native.
export const SpaceDeletion = ({ orgId }: { orgId: string }) => {
  const router = useRouter();
  const client = useQueryClient();
  const setActive = useSpaceStore((s) => s.setActive);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const preview = useQuery({ queryKey: ["space-deletion", orgId], queryFn: () => api.spaceDeletionPreview(orgId) });
  const remove = useMutation({
    mutationFn: () => api.deleteSpace(orgId, { confirmName: name }),
    onSuccess: async () => {
      setOpen(false);
      // Les espaces relus du serveur : l'accueil ouvre celui qui reste, ou l'aiguillage s'il n'y en a plus.
      const me = await client.fetchQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 0 });
      const next = me.spaces.find((s) => !s.isDemo);
      if (next) setActive(next.organizationId);
      router.replace("/");
    },
  });
  if (!preview.data || preview.data.isDemo) return null;
  const blocked = preview.data.coaches > 0;
  return (
    <View style={{ gap: space.sm }}>
      <SectionTitle>{t.title}</SectionTitle>
      <T variant="small">{blocked ? t.otherCoaches : t.hint}</T>
      {blocked ? null : (
        <Button
          testID="delete-space"
          label={t.open}
          variant="danger"
          feedback="error"
          onPress={() => {
            remove.reset();
            setName("");
            setOpen(true);
          }}
        />
      )}
      {open ? (
        <Sheet
          visible
          title={t.confirmTitle(preview.data.name)}
          onClose={() => setOpen(false)}
          footer={
            <Button
              testID="delete-space-confirm"
              label={remove.isPending ? t.deleting : t.confirm}
              variant="danger"
              loading={remove.isPending}
              disabled={name.trim() !== preview.data.name.trim()}
              onPress={() => remove.mutate()}
            />
          }
        >
          <T>{t.consequences(preview.data.athletes, preview.data.sessions)}</T>
          <Field
            testID="delete-space-name"
            label={t.nameLabel}
            value={name}
            onChangeText={setName}
            autoCorrect={false}
            autoCapitalize="none"
            error={
              remove.isError
                ? remove.error instanceof ApiError && remove.error.status < 500
                  ? remove.error.message
                  : m.common.genericError
                : null
            }
          />
        </Sheet>
      ) : null}
    </View>
  );
};
