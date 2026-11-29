import React from "react";

// Minimal, dependency-free renderer for the small markdown subset the support
// assistant is instructed to use: **bold**, *italic*, `code`, line breaks and
// simple bullet or numbered lists. Everything is built as React elements, so
// no raw HTML from the model is ever injected.

const INLINE = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;

function renderInline(text, keyPrefix) {
  return text
    .split(INLINE)
    .filter((part) => part !== "")
    .map((part, index) => {
      const key = `${keyPrefix}-${index}`;
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) {
        return <strong key={key}>{part.slice(2, -2)}</strong>;
      }
      if (part.length > 2 && part.startsWith("`") && part.endsWith("`")) {
        return <code key={key}>{part.slice(1, -1)}</code>;
      }
      if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) {
        return <em key={key}>{part.slice(1, -1)}</em>;
      }
      return <React.Fragment key={key}>{part}</React.Fragment>;
    });
}

export default function RichText({ text, className = "" }) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let list = null;

  const closeList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };

  lines.forEach((raw) => {
    const line = raw.trim();
    if (!line) {
      closeList();
      return;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (!list || list.ordered !== ordered) {
        closeList();
        list = { ordered, items: [] };
      }
      list.items.push((bullet || numbered)[1]);
      return;
    }
    closeList();
    blocks.push({ paragraph: line });
  });
  closeList();

  return (
    <div className={`support-rich ${className}`.trim()}>
      {blocks.map((block, index) => {
        if (block.paragraph) {
          return <p key={`b${index}`}>{renderInline(block.paragraph, `p${index}`)}</p>;
        }
        const Tag = block.ordered ? "ol" : "ul";
        return (
          <Tag key={`b${index}`}>
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex}>{renderInline(item, `l${index}-${itemIndex}`)}</li>
            ))}
          </Tag>
        );
      })}
    </div>
  );
}
