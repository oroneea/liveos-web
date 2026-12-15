import { addDailyDemoHistory } from './demo/daily-history.mjs';

export const EXAMPLE_ACCOUNT_ID = 'acc-liveos-sample-2026-autumn-v1';
const TRANSACTION_PREFIX = 'tx-liveos-sample-2026-autumn-v1-';
const EXAMPLE_ID = /^tx-liveos-sample-2026-autumn-v1-2026-(?:10|11)-\d{2}$/;
const CATEGORIES = {
  Продукты: 'cat_food',
  Кафе: 'cat_cafe',
  Транспорт: 'cat_transport',
  Жильё: 'cat_home',
  Здоровье: 'cat_health',
  Другое: 'cat_other_expense',
  Подработка: 'cat_freelance',
};

export function isLedgerExample(tx) {
  return EXAMPLE_ID.test(tx.id);
}

export function ledgerExamples(state, now = Date.now()) {
  const samples = [];
  addDailyDemoHistory(samples);
  const existing = new Set(state.transactions.map(tx => tx.id));
  return samples.flatMap(sample => {
    const id = TRANSACTION_PREFIX + sample.date;
    if (existing.has(id)) return [];
    const preferred = sample.type === 'income' && sample.category === 'Другое'
      ? 'cat_other_income' : CATEGORIES[sample.category];
    const categories = state.categories.filter(category => category.kind === sample.type);
    const category = categories.find(choice => choice.id === preferred) ?? categories[0];
    return [{
      id, date: sample.date, type: sample.type, amount: sample.amount,
      gelAmount: sample.amount, rate: 1, createdAt: now,
      [sample.type === 'income' ? 'to' : 'from']: EXAMPLE_ACCOUNT_ID,
      category: category?.id,
      note: `Тестовая операция · ${sample.category}`,
    }];
  });
}
