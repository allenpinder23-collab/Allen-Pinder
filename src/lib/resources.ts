import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { ResourceListSchema, type ResourceList } from "./journey";

/** Model for the resource search. Claude Opus 5.5 by default; override with ANTHROPIC_RESEARCH_MODEL. */
const RESEARCH_MODEL = process.env.ANTHROPIC_RESEARCH_MODEL || "claude-opus-5-5";
const EMIT = "emit_resources";

const SYSTEM = `You research real, current programs and tools for one client of Pinder's Prosperity Group, a veteran-owned financial education company in Columbus, Ohio. You follow the same rules as Allen's funding-finder:
- Use web search. Search separately for: (1) local city and county programs, (2) state programs (for Ohio, include OHFA), (3) national programs (HUD-approved housing counseling, SBA and its resource partners, CDFIs, veteran programs when the client is military), and (4) free credit-building or budgeting tools that fit the goal.
- Only list a program if you opened its official page (the program's own site or a .gov page) and it is open now or rolling. Aggregator sites are leads only: confirm on the official page first. Drop anything closed, wound down, or with an unverifiable deadline, and say how many you dropped and why in droppedNote.
- Say plainly when something is a loan rather than a grant.
- Give 6 to 12 items, best fit first. Each needs: what it is in one plain sentence, why it fits this client, the eligibility that matters (income limits, first-time buyer, ownership percent, location), amount and deadline when stated, and the official link.
- Never promise approval or amounts. No credit repair companies, no paid lead-generation sites, no lenders' sales pages.
- The client is a real person: do not invent programs, numbers or links.
When you are finished, call ${EMIT} exactly once with the list.`;

const EmitInputSchema = z.object({
  resources: z.array(
    z.object({
      title: z.string(),
      provider: z.string(),
      type: z.enum([
        "down_payment_assistance",
        "homebuyer_class",
        "housing_counseling",
        "grant",
        "loan_program",
        "credit_builder",
        "free_tool",
        "business_support",
        "other",
      ]),
      scope: z.enum(["local", "state", "national"]),
      whatItIs: z.string(),
      whyItFits: z.string(),
      eligibility: z.string(),
      amount: z.string().optional(),
      deadline: z.string().optional(),
      url: z.string(),
    })
  ),
  droppedNote: z.string().optional(),
});

function emitTool(): Anthropic.Tool {
  const schema = z.toJSONSchema(EmitInputSchema) as Record<string, unknown>;
  delete schema.$schema;
  return {
    name: EMIT,
    description: "Return the final, verified list of resources for this client.",
    input_schema: schema as Anthropic.Tool.InputSchema,
  };
}

/**
 * Searches official sites for programs, classes and tools that match a client's
 * goal and location. The advisor reviews the list before the client sees it.
 */
export async function searchResources(profile: string): Promise<ResourceList> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set. Add it to your environment (see .env.example).");
  const client = new Anthropic({ apiKey });

  const tools = [
    { type: "web_search_20260318", name: "web_search", max_uses: 12 },
    emitTool(),
  ] as unknown as Anthropic.ToolUnion[];

  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Today is ${new Date().toISOString().slice(0, 10)}. Find resources for this client:\n\n${profile}`,
    },
  ];

  for (let turn = 0; turn < 8; turn++) {
    const response = await client.messages
      .stream({
        model: RESEARCH_MODEL,
        max_tokens: 32000,
        system: SYSTEM,
        tools,
        tool_choice: { type: "auto" },
        output_config: { effort: "high" },
        messages,
      } as Anthropic.MessageStreamParams)
      .finalMessage();

    if (response.stop_reason === "refusal") throw new Error("The resource search was declined. Try again or add resources by hand.");

    const emit = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === EMIT
    );
    if (emit) {
      const parsed = EmitInputSchema.safeParse(emit.input);
      if (!parsed.success) throw new Error(`Resource list didn't match the expected shape: ${parsed.error.message}`);
      return ResourceListSchema.parse({
        resources: parsed.data.resources
          .filter((r) => /^https:\/\//i.test(r.url))
          .map((r, i) => ({ ...r, id: `r${i + 1}`, include: true })),
        droppedNote: parsed.data.droppedNote,
        searchedAt: new Date().toISOString(),
      });
    }

    // A long server-side search can pause; send the paused turn back unchanged to resume it.
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason !== "pause_turn") {
      messages.push({ role: "user", content: `Please call ${EMIT} now with the verified list.` });
    }
  }
  throw new Error("The resource search did not finish. Try again.");
}
