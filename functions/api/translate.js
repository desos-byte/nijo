export async function onRequestPost(context) {
  try {
    const body = await context.request.json();
    const { blocks, targetLang = "简体中文" } = body;

    if (!Array.isArray(blocks) || blocks.length === 0) {
      return Response.json({ error: "未提供需要翻译的文本块" }, { status: 400 });
    }

    const indexedBlocks = blocks.map((t, i) => ({
      id: i,
      text: String(t || "").trim(),
    }));

    const validBlocks = indexedBlocks.filter((b) => b.text.length > 0);
    if (validBlocks.length === 0) {
      return Response.json({ translations: blocks.map(() => "") });
    }

    const promptPayload = JSON.stringify(
      validBlocks.map((b) => ({ id: b.id, text: b.text }))
    );

    const aiResponse = await context.env.AI.run("@cf/qwen/qwen3-30b-a3b-fp8", {
      messages: [
        {
          role: "system",
          content: [
            `你是专业的漫画与文档翻译助手。请将输入 JSON 数组中的每一项 text 准确、自然地翻译成${targetLang}。`,
            "要求：",
            "1. 贴合漫画对话语气或文档语境，保留原文换行与拟声词氛围。",
            "2. 严格只输出合法的 JSON 数组，格式为：[{\"id\": 0, \"translation\": \"译文\"}, ...]，不要输出任何 Markdown 代码块标记或额外解释。",
          ].join("\n"),
        },
        {
          role: "user",
          content: promptPayload,
        },
      ],
      max_tokens: 2048,
    });

    const raw = (aiResponse?.response || "").trim();
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("模型未返回有效的 JSON 译文数组");
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const map = new Map(parsed.map((item) => [item.id, item.translation || ""]));
    const translations = indexedBlocks.map((b) =>
      b.text ? map.get(b.id) ?? "" : ""
    );

    return Response.json({ translations });
  } catch (err) {
    return Response.json(
      { error: err?.message || "翻译服务异常" },
      { status: 500 }
    );
  }
}
