// Retain the exact version read by this screen. A stale tab must not
// replace another tab's edits with its old in-memory copy.
export function localRecords(key, empty, normalize) {
  let snapshot;
  return {
    read() {
      snapshot = undefined;
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw === null ? empty() : JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error();
        const value = normalize(parsed);
        snapshot = raw;
        return value;
      } catch {
        // Never allow a failed read to turn into a write of an empty profile.
        return empty();
      }
    },
    write(value) {
      if (snapshot === undefined) throw Error('Не удалось прочитать записи. Сохранение заблокировано.');
      try {
        if (localStorage.getItem(key) === snapshot) {
          const next = JSON.stringify(value);
          localStorage.setItem(key, next);
          snapshot = next;
          return;
        }
      } catch {
        throw Error('Изменения не сохранены. Проверьте свободное место и доступ браузера к хранилищу.');
      }
      throw Error('Записи изменились в другой вкладке. Данные обновлены. Повторите действие.');
    },
  };
}
