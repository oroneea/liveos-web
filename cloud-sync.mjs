import { KEYS, classifySync, profileDigest, readProfile, sameProfile, writeProfile } from './sync-state.mjs?v=auto-cloud';

const PROFILE_MARKER = 'liveos.cloud-profile.v1';
const TABLE = 'liveos_profiles';
const REFRESH_MS = 10_000;

function readMarker() {
  const raw = localStorage.getItem(PROFILE_MARKER);
  let marker;
  try {
    marker = JSON.parse(raw);
  } catch {
    return null;
  }
  return marker && typeof marker.userId === 'string'
    && Number.isSafeInteger(marker.revision) && marker.revision > 0
    && /^[a-f0-9]{64}$/.test(marker.digest) ? marker : null;
}

export function createCloudSync(client, { canRefresh }) {
  let user = null;
  let ready = !client;
  let busy = false;
  let status = 'Проверяем вход…';
  let choices = [];
  let choiceRevision = null;
  let paint = () => {};

  function show(message, actions = [], revision = null) {
    status = message;
    choices = actions;
    choiceRevision = revision;
    paint();
  }

  function remember(owner, revision, digest) {
    localStorage.setItem(PROFILE_MARKER, JSON.stringify({ userId: owner, revision, digest }));
  }

  async function sync(action, expectedRevision = null) {
    if (!client || !user || busy || document.hidden) return;
    if (!navigator.locks) {
      show('Для синхронизации нужен современный браузер и защищённый адрес HTTPS.');
      return;
    }
    await navigator.locks.request('liveos-cloud-profile', {ifAvailable: !action}, async lock => {
      if (!lock || !user || busy) return;
      const owner = user.id;
      busy = true;
      paint();
      try {
        const {data: remote, error} = await client.from(TABLE).select('data,revision')
          .eq('user_id', owner).maybeSingle();
        if (user?.id !== owner) return;
        if (error) throw error;
        if (action && (remote?.revision ?? null) !== expectedRevision) {
          show('Облачная копия успела измениться. Проверяем свежую версию.');
          setTimeout(() => void sync(), 0);
          return;
        }
        const local = readProfile(localStorage);
        const marker = readMarker();
        const baseline = marker?.userId === owner ? marker : null;
        const localDigest = await profileDigest(local);
        const remoteDigest = remote ? await profileDigest(remote.data) : null;
        if (user?.id !== owner) return;
        const state = classifySync({
          localDigest, remoteDigest, baseline,
          remoteRevision: remote?.revision ?? null,
          localEmpty: KEYS.every(key => local[key] === null),
        });

        if (action && !sameProfile(local, readProfile(localStorage))) {
          show('Записи уже изменились. Повтори действие после проверки.');
          return;
        }
        if ((state === 'push' && !action) || (state === 'new' && action === 'upload')
            || (state === 'conflict' && action === 'upload')) {
          const table = client.from(TABLE);
          const request = remote
            ? table.update({data: local}).eq('user_id', owner).eq('revision', remote.revision)
            : table.insert({data: local});
          const result = await request.select('revision').maybeSingle();
          if (user?.id !== owner) return;
          if (result.error?.code === '23505' || (!result.error && !result.data)) {
            show('На другом устройстве появились изменения. Проверяем свежую копию…');
            setTimeout(() => void sync(), 0);
            return;
          }
          if (result.error) throw result.error;
          remember(owner, result.data.revision, localDigest);
          show('Изменения сохранены в облаке.');
          return;
        }
        if (remote && (state === 'pull' || action === 'download')) {
          const unchanged = sameProfile(local, readProfile(localStorage));
          if (!unchanged || (!action && !canRefresh())) {
            show('В облаке есть изменения. Закончи редактирование и загрузи их в настройках.', ['download'], remote.revision);
            return;
          }
          writeProfile(localStorage, remote.data);
          try {
            remember(owner, remote.revision, remoteDigest);
          } catch (error) {
            writeProfile(localStorage, local);
            throw error;
          }
          location.reload();
          return;
        }
        if (state === 'current') {
          remember(owner, remote.revision, remoteDigest);
          show('Облачная копия актуальна.');
        } else if (state === 'new') {
          show('Облачной копии пока нет. Можно перенести записи из этого браузера.', ['upload']);
        } else if (state === 'unlinked') {
          show('В аккаунте есть облачная копия. Скачай резервную копию локальных записей, прежде чем её загрузить.', ['download'], remote.revision);
        } else if (state === 'conflict') {
          show('Записи менялись на двух устройствах. Скачай резервную копию и выбери, какой набор сохранить.', ['download', 'upload'], remote.revision);
        } else {
          show('Ранее связанная облачная копия не найдена. Локальные данные сохранены.');
        }
      } catch {
        if (user?.id === owner) show('Не удалось связаться с облаком. Локальные записи доступны. Повторим проверку автоматически.');
      } finally {
        busy = false;
        paint();
      }
    });
  }

  if (client) {
    client.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => {
        const next = session?.user ?? null;
        const changed = !ready || user?.id !== next?.id;
        user = next;
        ready = true;
        if (changed) {
          try {
            if (user && readMarker()?.userId !== user.id) localStorage.removeItem(PROFILE_MARKER);
          } catch {
            show('Браузер ограничил доступ к локальным записям.');
            return;
          }
          show(user ? 'Проверяем облачные данные…' : '');
          void sync();
        }
      }, 0);
    });
    window.addEventListener('focus', () => void sync());
    document.addEventListener('visibilitychange', () => void sync());
    setInterval(() => void sync(), REFRESH_MS);
  }

  return {
    mount(container) {
      const title = document.createElement('h2');
      title.textContent = 'Облачная синхронизация';
      const controls = document.createElement('div');
      const message = document.createElement('p');
      message.setAttribute('role', 'status');
      container.append(title, controls, message);
      let renderedUser;
      let renderedReady;
      let renderedChoices = '';
      const button = (label, onClick) => {
        const node = document.createElement('button');
        node.type = 'button';
        node.textContent = label;
        node.onclick = onClick;
        controls.append(node);
      };
      paint = () => {
        if (!container.isConnected) return;
        message.textContent = client ? status : 'Облачное подключение не настроено.';
        if (!client) return;
        const optionKey = choices.join(',');
        if (renderedUser !== user?.id || renderedReady !== ready || renderedChoices !== optionKey) {
          renderedUser = user?.id;
          renderedReady = ready;
          renderedChoices = optionKey;
          controls.replaceChildren();
          if (ready && !user) {
            const form = document.createElement('form');
            form.innerHTML = `<label>Email <input type="email" autocomplete="email" required></label>
              <label>Пароль <input type="password" autocomplete="current-password" required></label>
              <button type="submit" value="login">Войти</button>
              <button type="submit" value="signup">Создать аккаунт</button>`;
            const [email, password] = form.querySelectorAll('input');
            form.onsubmit = async event => {
              event.preventDefault();
              if (busy) return;
              busy = true;
              paint();
              try {
                const credentials = {email: email.value.trim(), password: password.value};
                const signup = event.submitter?.value === 'signup';
                const result = signup
                  ? await client.auth.signUp({...credentials, options: {
                    emailRedirectTo: new URL('./', location.href).href,
                  }})
                  : await client.auth.signInWithPassword(credentials);
                if (result.error) show('Вход не выполнен. Проверь email и пароль или подтверждение почты.');
                else if (signup && !result.data.session) show('Подтверди email по ссылке в письме, затем войди.');
              } catch {
                show('Не удалось подключиться. Попробуй ещё раз.');
              } finally {
                busy = false;
                paint();
              }
            };
            controls.append(form);
          } else if (user) {
            const account = document.createElement('p');
            account.textContent = user.email ?? 'Облачный аккаунт';
            controls.append(account);
            button('Проверить синхронизацию', () => void sync());
            if (choices.includes('download')) button('Загрузить из облака', () => {
              const revision = choiceRevision;
              if (confirm('Заменить текущие записи в этом браузере облачной копией?')) void sync('download', revision);
            });
            if (choices.includes('upload')) button('Сохранить записи этого браузера в облаке', () => {
              const revision = choiceRevision;
              if (confirm('Сохранить записи этого браузера в текущем облачном аккаунте?')) void sync('upload', revision);
            });
            button('Выйти', async () => {
              busy = true;
              paint();
              try {
                const {error} = await client.auth.signOut({scope: 'local'});
                if (error) show('Не удалось выйти. Попробуй ещё раз.');
              } catch {
                show('Не удалось выйти. Попробуй ещё раз.');
              } finally {
                busy = false;
                paint();
              }
            });
          }
        }
        for (const element of controls.querySelectorAll('button')) element.disabled = busy;
      };
      paint();
    },
  };
}
