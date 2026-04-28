// Static data for initial app state
export const DEFAULT_STATIC_DATA = {
    users: [
        {
            id: 'u1',
            username: 'admin',
            // SHA256 hash for 'admin123'
            password_hash: '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
            role: 'admin',
            created_at: new Date().toISOString()
        },
        {
            id: 'u2',
            username: 'teacher',
            // SHA256 hash for 'teacher123'
            password_hash: 'cde383eee8ee7a4400adf7a15f716f179a2eb97646b37e089eb8d6d04e663416',
            role: 'teacher',
            created_at: new Date().toISOString()
        }

    ],
    students: [
        {
            id: 's1',
            name: 'John Doe',
            student_number: '2024-0001',
            rfid: '1234567890',
            grade: 'Grade 1',
            parent_phone: '09123456789',
            archived: false,
            avatars: null
        },
        {
            id: 's2',
            name: 'Jane Smith',
            student_number: '2024-0002',
            rfid: '0987654321',
            grade: 'Grade 2',
            parent_phone: '09123456780',
            archived: false,
            avatars: null
        },
        {
            id: 's3',
            name: 'Alice Johnson',
            student_number: '2024-0003',
            rfid: '1122334455',
            grade: 'Grade 3',
            parent_phone: '09123456781',
            archived: false,
            avatars: null
        },
        {
            id: 's4',
            name: 'Bob Brown',
            student_number: '2024-0004',
            rfid: '5544332211',
            grade: 'Grade 1',
            parent_phone: '09123456782',
            archived: false,
            avatars: null
        },
        {
            id: 's5',
            name: 'Charlie Davis',
            student_number: '2024-0005',
            rfid: '6677889900',
            grade: 'Kinder',
            parent_phone: '09123456783',
            archived: true,
            archived_at: new Date().toISOString(),
            avatars: null
        }
    ],
    grade_scan_config: [
        { id: 'g1', grade: 'Kinder', first_scan_start: '07:30', first_scan_end: '08:00', second_scan_start: '11:30', second_scan_end: '12:00' },
        { id: 'g2', grade: 'Grade 1', first_scan_start: '07:30', first_scan_end: '08:00', second_scan_start: '12:30', second_scan_end: '13:00' },
        { id: 'g3', grade: 'Grade 2', first_scan_start: '07:30', first_scan_end: '08:00', second_scan_start: '12:30', second_scan_end: '13:00' },
        { id: 'g4', grade: 'Grade 3', first_scan_start: '07:30', first_scan_end: '08:00', second_scan_start: '12:30', second_scan_end: '13:00' }
    ],
    rfid_scans_history: [],
    sms_history: []
};

export function initializeMockData() {
    const keys = {
        'app.users': DEFAULT_STATIC_DATA.users,
        'app.students': DEFAULT_STATIC_DATA.students,
        'app.grade_scan_config': DEFAULT_STATIC_DATA.grade_scan_config,
        'app.attendance': DEFAULT_STATIC_DATA.rfid_scans_history,
        'app.sms_history': DEFAULT_STATIC_DATA.sms_history
    };

    for (const [key, data] of Object.entries(keys)) {
        if (!localStorage.getItem(key)) {
            localStorage.setItem(key, JSON.stringify(data));
        }
    }
}
