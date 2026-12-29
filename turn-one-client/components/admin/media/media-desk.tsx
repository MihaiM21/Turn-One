"use client";

import { AdminsOnly } from "@/components/admin/admins-only";
import { Desk } from "@/components/workbench/desk";
import { useAnswer } from "@/hooks/use-answer";
import { useAddress } from "@/lib/admin/address";
import { getPictures } from "@/lib/admin/media";
import { ADMIN_MEDIA_LAYOUTS, ADMIN_MEDIA_PANELS, type AdminMediaPanelId } from "@/lib/workbench/levels";

import { PicturePanel } from "./picture-panel";
import { PicturesPanel } from "./pictures-panel";

const IDS = Object.keys(ADMIN_MEDIA_PANELS) as AdminMediaPanelId[];

export function AdminMediaDesk() {
  return (
    <AdminsOnly title={ADMIN_MEDIA_PANELS.pictures}>
      <Media />
    </AdminsOnly>
  );
}

function Media() {
  const [search, write] = useAddress();
  const picked = search.get("picture");
  const pictures = useAnswer("pictures", getPictures);

  const panel = (id: AdminMediaPanelId) => {
    if (id === "pictures") {
      return { node: <PicturesPanel pictures={pictures} search={search.get("search") ?? ""} onSearch={(typed) => write({ search: typed })} picked={picked} onPick={(picture) => write({ picture })} /> };
    }
    return {
      node: (
        <PicturePanel
          key={picked ?? "none"}
          id={picked}
          picture={pictures.data?.find((p) => p.id === picked)}
          isListed={!!pictures.data}
          onChanged={pictures.reload}
          onDeleted={() => {
            write({ picture: null });
            pictures.reload();
          }}
        />
      ),
    };
  };
  return <Desk page="admin-media" ids={IDS} names={ADMIN_MEDIA_PANELS} layouts={ADMIN_MEDIA_LAYOUTS} panel={panel} />;
}
