import { notFound } from "next/navigation";
import { authorizedRagUser } from "../../lib/rag/access";
import { ragCorpusInfo } from "../../lib/rag/retrieval";
import AssistantClient from "./AssistantClient";
import "./style.css";

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  if (!(await authorizedRagUser())) notFound();
  return <AssistantClient available={Boolean(process.env.OPENAI_API_KEY)} corpus={ragCorpusInfo} />;
}
