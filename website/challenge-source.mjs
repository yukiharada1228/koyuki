/** Explicit exercise sources, shared by the site build and package verifier. */
function amountLimitSolution(source) {
  const condition = 'expense.amount <= 0';
  if (source.split(condition).length !== 2)
    throw Error('Update the amount-limit exercise: its source condition changed');
  return source.replace(condition, condition + ' ||\n      expense.amount > 10000');
}

export function createChallenges(source) {
  const integerCheck = 'Number.isSafeInteger(expense.amount)';
  if (source.split(integerCheck).length !== 2)
    throw Error('Update the integer exercise: its source condition changed');
  return [
    {
      id: 'amount-limit-challenge',
      title: '申請金額を1万円以下にする',
      description: '正の整数という条件を保ち、1万円を超える申請もInvalidAmountで拒否してください。1万円は成功、1万1円は失敗になることをプレビューで確かめます。',
      hint: 'validate-amountの拒否条件に、amountが10000より大きい場合を加えます。成功時の状態遷移はそのまま再利用できます。',
      explanation: '判定に上限を加えます。成功時の状態遷移は変更しません。',
      initial: source,
      solution: amountLimitSolution(source),
    },
    {
      id: 'integer-amount-challenge',
      title: '小数の申請を状態遷移の前に止める',
      description: 'この課題では検証に不具合があります。1200は成功させ、1.5はInvalidAmountで拒否してください。丸めて保存するのではなく、検証で失敗させ、submitへ進めないようにします。この課題に1万円の上限はありません。',
      hint: 'Number.isFiniteは小数にもtrueを返します。金額を変更せず、安全な整数であるか検証する関数へ戻してください。',
      explanation: 'Number.isSafeIntegerで安全な整数だけを受け付けます。小数は丸めず、状態遷移の前にInvalidAmountで止めます。',
      initial: source.replace(integerCheck, 'Number.isFinite(expense.amount)'),
      solution: source,
    },
  ];
}
