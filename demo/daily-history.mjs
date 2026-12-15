export function addDailyDemoHistory(events) {
  const seededPrefixes = ['history-', 'november-demo-', 'daily-demo-'];

  const hasSample = new Set(
    events
      .filter(event => typeof event.sampleId === 'string'
        && seededPrefixes.some(prefix => event.sampleId.startsWith(prefix)))
      .map(event => event.date)
  );

  const expenseCategories = ['Продукты', 'Кафе', 'Транспорт', 'Жильё', 'Здоровье', 'Другое'];
  const accounts = ['Карта', 'Наличные'];
  const expenseBase = [12, 24, 36, 48, 60, 18, 30, 42];
  const incomeBase = [150, 220, 90, 180];

  const months = [
    { year: 2026, month: 10, days: 31 },
    { year: 2026, month: 11, days: 30 }
  ];

  let seq = 0;
  const additions = [];

  for (const { year, month, days } of months) {
    for (let d = 1; d <= days; d++) {
      seq++;
      const mm = String(month).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      const date = `${year}-${mm}-${dd}`;

      if (hasSample.has(date)) continue;

      const isIncome = d % 7 === 0 || (month === 11 && d === 15);
      const account = accounts[(d + month) % 2];

      if (isIncome) {
        const amount = incomeBase[(d + month) % incomeBase.length] + (month === 11 ? 15 : 0);
        additions.push({
          sampleId: `daily-demo-${date}`,
          date,
          type: 'income',
          amount: amount * 100,
          category: d % 14 === 0 ? 'Подработка' : 'Другое',
          note: `Демо: доход ${dd}.${mm}.${year}`,
          to: account
        });
      } else {
        const category = expenseCategories[(d + month) % expenseCategories.length];
        const amount = expenseBase[(seq + month) % expenseBase.length] + (month === 11 ? 3 : 0);
        additions.push({
          sampleId: `daily-demo-${date}`,
          date,
          type: 'expense',
          amount: amount * 100,
          category,
          note: `Демо: расход ${dd}.${mm}.${year}`,
          from: account
        });
      }
    }
  }

  events.push(...additions);
}
