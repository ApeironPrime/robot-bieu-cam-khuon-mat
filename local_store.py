"""Thread-safe atomic JSON store for local profiles, notes, and reminders."""
import json
import math
import os
from pathlib import Path
import tempfile
import threading
import time
import uuid

LABELS = (
    'sadLike', 'smiling', 'tenseLike', 'surprised', 'pucker', 'softSmile',
    'halfSmile', 'laughing', 'puff', 'pressed', 'rolled', 'funnel',
    'sideMouth', 'raised', 'oneBrow', 'squint', 'wide', 'fear',
    'discomfort', 'eyesClosed', 'thoughtful', 'yawn', 'wink',
)
VALID_SAMPLE_KEYS = frozenset(LABELS) | {'neutral'}
VECTOR_SIZE = 40
MAX_PER_LABEL = 8
MAX_PROFILES = 30
MAX_NOTES = 200
MAX_REMINDERS = 200
SENSITIVITIES = ('low', 'medium', 'high')

DEFAULT_SETTINGS = {
    'workMinutes': 25,
    'shortBreakMinutes': 5,
    'longBreakMinutes': 15,
    'cyclesBeforeLong': 4,
    'eye2020Minutes': 20,
    'eyeRubSensitivity': 'medium',
}


class StoreError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code = code
        self.status = status


def _now_ms():
    return int(time.time() * 1000)


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def validate_vector(vec):
    if not isinstance(vec, list) or len(vec) != VECTOR_SIZE:
        return False
    return all(_is_number(x) and abs(x) <= 1.0 for x in vec)


def validate_samples(samples):
    if not isinstance(samples, dict):
        raise StoreError('invalid_samples', 'Dữ liệu mẫu biểu cảm phải là một object JSON.', 400)
    cleaned = {}
    for key, group in samples.items():
        if key not in VALID_SAMPLE_KEYS:
            raise StoreError('invalid_label', f'Nhãn biểu cảm không hợp lệ: {key}.', 400)
        if not isinstance(group, list):
            raise StoreError('invalid_samples', f'Nhóm mẫu {key} phải là danh sách.', 400)
        if len(group) > MAX_PER_LABEL * 2:
            raise StoreError('too_many_samples', f'Nhóm {key} vượt quá giới hạn mẫu cho phép.', 400)
        valid_group = []
        for vec in group:
            if not validate_vector(vec):
                raise StoreError('invalid_vector', f'Vector mẫu trong {key} phải gồm {VECTOR_SIZE} số hợp lệ trong [-1, 1].', 400)
            valid_group.append([round(float(x), 4) for x in vec])
        if valid_group:
            cleaned[key] = valid_group[-MAX_PER_LABEL:]
    return cleaned


def validate_settings(settings, base=None):
    merged = dict(DEFAULT_SETTINGS if base is None else base)
    if settings is None:
        return merged
    if not isinstance(settings, dict):
        raise StoreError('invalid_settings', 'Cài đặt Pomodoro không hợp lệ.', 400)
    bounds = {
        'workMinutes': (1, 120),
        'shortBreakMinutes': (1, 60),
        'longBreakMinutes': (1, 90),
        'cyclesBeforeLong': (1, 12),
        'eye2020Minutes': (1, 60),
    }
    for key, (low, high) in bounds.items():
        if key in settings:
            val = settings[key]
            if not _is_number(val):
                raise StoreError('invalid_settings', f'Giá trị {key} không hợp lệ.', 400)
            merged[key] = max(low, min(high, int(round(val))))
    if 'eyeRubSensitivity' in settings:
        sens = settings['eyeRubSensitivity']
        if sens not in SENSITIVITIES:
            raise StoreError('invalid_settings', 'Độ nhạy dụi mắt phải là low, medium hoặc high.', 400)
        merged['eyeRubSensitivity'] = sens
    return merged


def _clean_name(name, fallback='Hồ sơ mới'):
    if not isinstance(name, str):
        raise StoreError('invalid_name', 'Tên hồ sơ không hợp lệ.', 400)
    text = ' '.join(name.strip().split())
    if not text:
        return fallback
    if len(text) > 60:
        raise StoreError('invalid_name', 'Tên hồ sơ tối đa 60 ký tự.', 400)
    return text


def _parse_due_at(value):
    if _is_number(value):
        ms = int(round(value))
        if ms <= 0:
            raise StoreError('invalid_due', 'Thời gian nhắc lịch không hợp lệ.', 400)
        return ms
    if isinstance(value, str) and value.strip():
        from datetime import datetime
        raw = value.strip()
        if raw.endswith('Z'):
            raw = raw[:-1] + '+00:00'
        try:
            dt = datetime.fromisoformat(raw)
        except ValueError:
            raise StoreError('invalid_due', 'Định dạng thời gian ISO không hợp lệ.', 400) from None
        if dt.tzinfo is None:
            return int(round(dt.timestamp() * 1000))
        return int(round(dt.timestamp() * 1000))
    raise StoreError('invalid_due', 'Thiếu thời gian nhắc lịch.', 400)


class LocalStore:
    """Manage data/profiles.json, data/notes.json, and data/reminders.json atomically."""

    def __init__(self, data_dir):
        self.data_dir = Path(data_dir)
        self._lock = threading.Lock()
        self.profiles_path = self.data_dir / 'profiles.json'
        self.notes_path = self.data_dir / 'notes.json'
        self.reminders_path = self.data_dir / 'reminders.json'

    def _ensure_dir(self):
        self.data_dir.mkdir(parents=True, exist_ok=True)

    def _read_json(self, path, default_factory):
        if not path.is_file():
            return default_factory()
        try:
            return json.loads(path.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            return default_factory()

    def _atomic_write(self, path, data):
        self._ensure_dir()
        fd, tmp_name = tempfile.mkstemp(dir=str(self.data_dir), prefix=path.stem + '.', suffix='.tmp')
        tmp_path = Path(tmp_name)
        try:
            with os.fdopen(fd, 'w', encoding='utf-8') as handle:
                json.dump(data, handle, ensure_ascii=False, indent=2)
                handle.flush()
                os.fsync(handle.fileno())
            os.replace(tmp_path, path)
        except Exception:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass
            raise

    def _default_profiles_data(self):
        now = _now_ms()
        return {
            'activeProfileId': 'default',
            'profiles': [{
                'id': 'default',
                'name': 'Mặc định',
                'createdAt': now,
                'updatedAt': now,
                'samples': {},
                'settings': dict(DEFAULT_SETTINGS),
            }],
        }

    def _load_profiles_unlocked(self):
        data = self._read_json(self.profiles_path, self._default_profiles_data)
        if not isinstance(data, dict) or not isinstance(data.get('profiles'), list) or not data['profiles']:
            data = self._default_profiles_data()
            self._atomic_write(self.profiles_path, data)
        profiles = []
        for item in data['profiles']:
            if not isinstance(item, dict) or not isinstance(item.get('id'), str):
                continue
            item.setdefault('name', 'Mặc định')
            item.setdefault('createdAt', _now_ms())
            item.setdefault('updatedAt', item['createdAt'])
            try:
                item['samples'] = validate_samples(item.get('samples', {}))
            except StoreError:
                item['samples'] = {}
            try:
                item['settings'] = validate_settings(item.get('settings'))
            except StoreError:
                item['settings'] = dict(DEFAULT_SETTINGS)
            profiles.append(item)
        if not profiles:
            data = self._default_profiles_data()
            self._atomic_write(self.profiles_path, data)
            return data
        active_id = data.get('activeProfileId')
        if not any(p['id'] == active_id for p in profiles):
            active_id = profiles[0]['id']
        return {'activeProfileId': active_id, 'profiles': profiles}

    def get_profiles(self):
        with self._lock:
            return self._load_profiles_unlocked()

    def handle_profiles_action(self, payload):
        if not isinstance(payload, dict):
            raise StoreError('invalid_request', 'Yêu cầu hồ sơ không hợp lệ.', 400)
        action = payload.get('action')
        with self._lock:
            data = self._load_profiles_unlocked()
            profiles = data['profiles']
            now = _now_ms()

            if action == 'create':
                if len(profiles) >= MAX_PROFILES:
                    raise StoreError('limit_reached', f'Tối đa {MAX_PROFILES} hồ sơ.', 400)
                name = _clean_name(payload.get('name', ''), 'Hồ sơ mới')
                samples = validate_samples(payload.get('samples', {})) if 'samples' in payload else {}
                settings = validate_settings(payload.get('settings'))
                profile = {
                    'id': 'p_' + uuid.uuid4().hex[:10],
                    'name': name,
                    'createdAt': now,
                    'updatedAt': now,
                    'samples': samples,
                    'settings': settings,
                }
                profiles.append(profile)
                data['activeProfileId'] = profile['id']
                self._atomic_write(self.profiles_path, data)
                return {**data, 'profile': profile}

            if action == 'switch':
                pid = payload.get('id')
                target = next((p for p in profiles if p['id'] == pid), None)
                if target is None:
                    raise StoreError('not_found', 'Không tìm thấy hồ sơ.', 404)
                data['activeProfileId'] = pid
                self._atomic_write(self.profiles_path, data)
                return {**data, 'profile': target}

            if action == 'rename':
                pid = payload.get('id') or data['activeProfileId']
                target = next((p for p in profiles if p['id'] == pid), None)
                if target is None:
                    raise StoreError('not_found', 'Không tìm thấy hồ sơ.', 404)
                name = _clean_name(payload.get('name', ''), '')
                if not name:
                    raise StoreError('invalid_name', 'Tên hồ sơ không được để trống.', 400)
                target['name'] = name
                target['updatedAt'] = now
                self._atomic_write(self.profiles_path, data)
                return {**data, 'profile': target}

            if action == 'delete':
                pid = payload.get('id')
                if len(profiles) <= 1:
                    raise StoreError('cannot_delete_last', 'Cần giữ lại ít nhất một hồ sơ.', 400)
                idx = next((i for i, p in enumerate(profiles) if p['id'] == pid), None)
                if idx is None:
                    raise StoreError('not_found', 'Không tìm thấy hồ sơ cần xóa.', 404)
                profiles.pop(idx)
                if data['activeProfileId'] == pid:
                    data['activeProfileId'] = profiles[0]['id']
                self._atomic_write(self.profiles_path, data)
                active = next(p for p in profiles if p['id'] == data['activeProfileId'])
                return {**data, 'profile': active}

            if action == 'save_samples':
                pid = payload.get('id') or data['activeProfileId']
                target = next((p for p in profiles if p['id'] == pid), None)
                if target is None:
                    raise StoreError('not_found', 'Không tìm thấy hồ sơ.', 404)
                if 'samples' not in payload and 'settings' not in payload:
                    raise StoreError('invalid_request', 'Thiếu samples hoặc settings để lưu.', 400)
                if 'samples' in payload:
                    target['samples'] = validate_samples(payload['samples'])
                if 'settings' in payload:
                    target['settings'] = validate_settings(payload['settings'], target.get('settings'))
                target['updatedAt'] = now
                self._atomic_write(self.profiles_path, data)
                return {**data, 'profile': target}

            if action == 'import':
                if len(profiles) >= MAX_PROFILES:
                    raise StoreError('limit_reached', f'Tối đa {MAX_PROFILES} hồ sơ.', 400)
                raw = payload.get('data') if isinstance(payload.get('data'), dict) else payload
                if not isinstance(raw, dict):
                    raise StoreError('invalid_import', 'Dữ liệu nhập không phải JSON hợp lệ.', 400)
                source = raw.get('profile') if isinstance(raw.get('profile'), dict) else raw
                if 'samples' in source:
                    samples = validate_samples(source.get('samples', {}))
                    name = _clean_name(payload.get('name') or source.get('name', 'Hồ sơ nhập'), 'Hồ sơ nhập')
                    settings = validate_settings(source.get('settings'))
                else:
                    # Support importing raw legacy {label: [...]} map directly
                    samples = validate_samples(source)
                    name = _clean_name(payload.get('name', 'Hồ sơ nhập'), 'Hồ sơ nhập')
                    settings = dict(DEFAULT_SETTINGS)
                profile = {
                    'id': 'p_' + uuid.uuid4().hex[:10],
                    'name': name,
                    'createdAt': now,
                    'updatedAt': now,
                    'samples': samples,
                    'settings': settings,
                }
                profiles.append(profile)
                data['activeProfileId'] = profile['id']
                self._atomic_write(self.profiles_path, data)
                return {**data, 'profile': profile}

            raise StoreError('invalid_action', 'Hành động hồ sơ không được hỗ trợ.', 400)

    def _load_notes_unlocked(self):
        data = self._read_json(self.notes_path, lambda: {'notes': []})
        notes = data.get('notes') if isinstance(data, dict) else None
        return {'notes': notes if isinstance(notes, list) else []}

    def list_notes(self):
        with self._lock:
            return self._load_notes_unlocked()['notes']

    def add_note(self, content, tag=''):
        if not isinstance(content, str) or not 0 < len(content.strip()) <= 500:
            raise StoreError('invalid_note', 'Nội dung ghi chú phải từ 1 đến 500 ký tự.', 400)
        tag_str = '' if tag is None else str(tag).strip()
        if len(tag_str) > 40:
            raise StoreError('invalid_tag', 'Thẻ ghi chú tối đa 40 ký tự.', 400)
        with self._lock:
            data = self._load_notes_unlocked()
            notes = data['notes']
            if len(notes) >= MAX_NOTES:
                notes = notes[-(MAX_NOTES - 1):]
            note = {
                'id': 'n_' + uuid.uuid4().hex[:10],
                'content': content.strip(),
                'tag': tag_str,
                'createdAt': _now_ms(),
            }
            notes.append(note)
            data['notes'] = notes
            self._atomic_write(self.notes_path, data)
            return note

    def delete_note(self, note_id):
        if not isinstance(note_id, str) or not note_id.strip():
            raise StoreError('invalid_id', 'Thiếu mã ghi chú cần xóa.', 400)
        with self._lock:
            data = self._load_notes_unlocked()
            before = len(data['notes'])
            data['notes'] = [n for n in data['notes'] if n.get('id') != note_id]
            if len(data['notes']) == before:
                raise StoreError('not_found', 'Không tìm thấy ghi chú.', 404)
            self._atomic_write(self.notes_path, data)
            return data['notes']

    def handle_notes_action(self, payload):
        if not isinstance(payload, dict):
            raise StoreError('invalid_request', 'Yêu cầu ghi chú không hợp lệ.', 400)
        action = payload.get('action')
        if action == 'add':
            note = self.add_note(payload.get('content', ''), payload.get('tag', ''))
            return {'note': note, 'notes': self.list_notes()}
        if action == 'delete':
            notes = self.delete_note(payload.get('id', ''))
            return {'notes': notes}
        raise StoreError('invalid_action', 'Hành động ghi chú không được hỗ trợ.', 400)

    def _load_reminders_unlocked(self):
        data = self._read_json(self.reminders_path, lambda: {'reminders': []})
        reminders = data.get('reminders') if isinstance(data, dict) else None
        return {'reminders': reminders if isinstance(reminders, list) else []}

    def list_reminders(self):
        with self._lock:
            return self._load_reminders_unlocked()['reminders']

    def add_reminder(self, title, due_at):
        if not isinstance(title, str) or not 0 < len(title.strip()) <= 200:
            raise StoreError('invalid_reminder', 'Nội dung nhắc lịch phải từ 1 đến 200 ký tự.', 400)
        due_ms = _parse_due_at(due_at)
        with self._lock:
            data = self._load_reminders_unlocked()
            reminders = data['reminders']
            if len(reminders) >= MAX_REMINDERS:
                reminders = reminders[-(MAX_REMINDERS - 1):]
            reminder = {
                'id': 'r_' + uuid.uuid4().hex[:10],
                'title': title.strip(),
                'dueAt': due_ms,
                'done': False,
                'createdAt': _now_ms(),
            }
            reminders.append(reminder)
            reminders.sort(key=lambda item: item.get('dueAt', 0))
            data['reminders'] = reminders
            self._atomic_write(self.reminders_path, data)
            return reminder

    def complete_reminder(self, reminder_id, done=True):
        if not isinstance(reminder_id, str) or not reminder_id.strip():
            raise StoreError('invalid_id', 'Thiếu mã nhắc lịch.', 400)
        with self._lock:
            data = self._load_reminders_unlocked()
            target = next((r for r in data['reminders'] if r.get('id') == reminder_id), None)
            if target is None:
                raise StoreError('not_found', 'Không tìm thấy nhắc lịch.', 404)
            target['done'] = bool(done)
            self._atomic_write(self.reminders_path, data)
            return target

    def delete_reminder(self, reminder_id):
        if not isinstance(reminder_id, str) or not reminder_id.strip():
            raise StoreError('invalid_id', 'Thiếu mã nhắc lịch cần xóa.', 400)
        with self._lock:
            data = self._load_reminders_unlocked()
            before = len(data['reminders'])
            data['reminders'] = [r for r in data['reminders'] if r.get('id') != reminder_id]
            if len(data['reminders']) == before:
                raise StoreError('not_found', 'Không tìm thấy nhắc lịch.', 404)
            self._atomic_write(self.reminders_path, data)
            return data['reminders']

    def handle_reminders_action(self, payload):
        if not isinstance(payload, dict):
            raise StoreError('invalid_request', 'Yêu cầu nhắc lịch không hợp lệ.', 400)
        action = payload.get('action')
        if action == 'add':
            reminder = self.add_reminder(payload.get('title', ''), payload.get('dueAt'))
            return {'reminder': reminder, 'reminders': self.list_reminders()}
        if action == 'complete':
            reminder = self.complete_reminder(payload.get('id', ''), payload.get('done', True))
            return {'reminder': reminder, 'reminders': self.list_reminders()}
        if action == 'delete':
            reminders = self.delete_reminder(payload.get('id', ''))
            return {'reminders': reminders}
        raise StoreError('invalid_action', 'Hành động nhắc lịch không được hỗ trợ.', 400)
