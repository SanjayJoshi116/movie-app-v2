import { Space, Tag } from "antd";
import { Link } from "react-router-dom";
import type { NamedLink } from "../utils/detailLinks";

/** Named links as tags (company-keyword-pages): studios and keywords on both detail pages. */
export function LinkTags({ links, to }: { links: NamedLink[]; to: (id: number) => string }) {
  return (
    <Space size={[4, 4]} wrap>
      {links.map((l) => (
        <Link key={l.id} to={to(l.id)}>
          <Tag style={{ margin: 0, cursor: "pointer" }}>{l.name}</Tag>
        </Link>
      ))}
    </Space>
  );
}
