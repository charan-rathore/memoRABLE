import { example, parseBrief } from "@/studio/brief";
import { Studio } from "@/studio/studio";

export const metadata = {
  title: "memoRABLE · Private document studio",
  description: "Turn PDFs and notes into illustrated postcards, formatted email drafts and Excel sheets. Review the source and design in your browser.",
};

export default function Page() {
  return <Studio sample={parseBrief(example, "Alpine restoration.md")} />;
}
