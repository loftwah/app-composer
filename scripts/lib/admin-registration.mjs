import ts from "typescript";

// Read only the reviewed JSON binding. Never run a plugin to discover routes.
export function adminRows(pages, cabinet) {
  return pages.elements.flatMap((row) => {
    if (!ts.isSpreadElement(row)) return [row];
    let expr = row.expression;
    while (ts.isParenthesizedExpression(expr)) expr = expr.expression;
    if (
      !ts.isConditionalExpression(expr) ||
      expr.condition.getText() !== "cabinet.enabled" ||
      typeof cabinet?.enabled !== "boolean" ||
      !ts.isArrayLiteralExpression(expr.whenTrue) ||
      !ts.isArrayLiteralExpression(expr.whenFalse)
    )
      throw Error(
        "Unknown admin page spread in " + row.getSourceFile().fileName,
      );
    return adminRows(cabinet.enabled ? expr.whenTrue : expr.whenFalse, cabinet);
  });
}
