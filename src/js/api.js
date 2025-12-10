
// ApiService: Supabase-backed when available, with localStorage fallback for offline mode
// Exposes methods used by the app for students, attendance, and notifications.

const LS_KEYS = {
  students: 'app.students',
  attendance: 'app.attendance',
  notifications: 'app.notifications',
  sms_history: 'app.sms_history'
};

function getSupabaseClient() {
  return typeof window !== 'undefined' ? (window.supabaseClient || null) : null;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {
    // ignore storage errors
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Students
export async function fetchStudents() {
  const supabase = getSupabaseClient();
  console.log('fetchStudents: supabase client available:', !!supabase);
  if (supabase) {
    console.log('fetchStudents: making Supabase query...');
    const { data, error } = await supabase.from('students').select('*').eq('archived', false).order('name', { ascending: true });
    console.log('fetchStudents: query result - data:', data, 'error:', error);
    if (error) {
      console.error('fetchStudents error:', error);
      return [];
    }
    const result = Array.isArray(data) ? data : [];
    console.log('fetchStudents: returning array of length:', result.length);
    return result;
  }
  console.log('fetchStudents: using localStorage fallback');
  const localData = readJson(LS_KEYS.students, []);
  console.log('fetchStudents: localStorage data length:', localData.length);
  return localData.filter(s => !s.archived);
}

export async function addStudent(student, photoFile = null) {
  const supabase = getSupabaseClient();
  if (supabase) {
    let avatarUrl = null;

    // Upload photo if provided
    if (photoFile) {
      try {
        const fileExt = photoFile.name.split('.').pop().toLowerCase();
        const fileName = `${student.student_number}_${Date.now()}.${fileExt}`;

        console.log('Uploading photo:', fileName);

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(fileName, photoFile, {
            cacheControl: '3600',
            upsert: false
          });

        if (uploadError) {
          console.error('Error uploading photo:', uploadError);
          throw new Error(`Photo upload failed: ${uploadError.message}`);
        }

        console.log('Photo uploaded successfully:', uploadData);

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('avatars')
          .getPublicUrl(fileName);

        avatarUrl = urlData.publicUrl;
        console.log('Public URL generated:', avatarUrl);

      } catch (uploadError) {
        console.error('Photo upload error:', uploadError);
        throw uploadError;
      }
    }

    // Validate RFID uniqueness if provided
    if (student.rfid && student.rfid.trim()) {
      const { data: existingStudent, error: checkError } = await supabase
        .from('students')
        .select('id')
        .eq('rfid', student.rfid.trim())
        .maybeSingle();

      if (checkError) {
        console.error('Error checking RFID uniqueness:', checkError);
        throw new Error('Error validating RFID uniqueness');
      }

      if (existingStudent) {
        throw new Error(`RFID "${student.rfid}" is already assigned to another student`);
      }
    }

    const studentData = { ...student, avatars: avatarUrl };

    console.log('Inserting student data:', studentData);

    const { data, error } = await supabase.from('students').insert(studentData).select('*');
    if (error) {
      console.error('Error inserting student:', error);
      throw error;
    }

    console.log('Student inserted successfully:', data);
    return data || [];
  }
  const list = readJson(LS_KEYS.students, []);
  const toInsert = { id: uid(), archived: false, ...student };
  list.push(toInsert);
  writeJson(LS_KEYS.students, list);
  return [toInsert];
}

export async function updateStudent(studentId, updates) {
  const supabase = getSupabaseClient();
  if (supabase) {
    // Validate RFID uniqueness if RFID is being updated
    if (updates.rfid && updates.rfid.trim()) {
      const { data: existingStudent, error: checkError } = await supabase
        .from('students')
        .select('id')
        .eq('rfid', updates.rfid.trim())
        .neq('id', studentId) // Exclude current student
        .maybeSingle();

      if (checkError) {
        console.error('Error checking RFID uniqueness:', checkError);
        throw new Error('Error validating RFID uniqueness');
      }

      if (existingStudent) {
        throw new Error(`RFID "${updates.rfid}" is already assigned to another student`);
      }
    }

    const { data, error } = await supabase.from('students').update(updates).eq('id', studentId).select('*');
    if (error) throw error;
    return data || [];
  }
  const list = readJson(LS_KEYS.students, []);
  const idx = list.findIndex(s => String(s.id) === String(studentId));
  if (idx !== -1) {
    list[idx] = { ...list[idx], ...updates };
    writeJson(LS_KEYS.students, list);
    return [list[idx]];
  }
  return [];
}

export async function archiveStudent(studentId) {
  return updateStudent(studentId, { archived: true, archived_at: new Date().toISOString() });
}

export async function unarchiveStudent(studentId) {
  return updateStudent(studentId, { archived: false, archived_at: null });
}

export async function deleteStudent(studentId) {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.from('students').delete().eq('id', studentId).select('*');
    if (error) throw error;
    return data || [];
  }
  // For localStorage, remove from the array
  const list = readJson(LS_KEYS.students, []);
  const idx = list.findIndex(s => String(s.id) === String(studentId));
  if (idx !== -1) {
    const deleted = list.splice(idx, 1);
    writeJson(LS_KEYS.students, list);
    return deleted;
  }
  return [];
}

export async function fetchArchivedStudents() {
  const supabase = getSupabaseClient();
  console.log('fetchArchivedStudents: supabase client available:', !!supabase);
  if (supabase) {
    console.log('fetchArchivedStudents: making Supabase query...');
    const { data, error } = await supabase.from('students').select('*').eq('archived', true).order('name', { ascending: true });
    console.log('fetchArchivedStudents: query result - data:', data, 'error:', error);
    if (error) {
      console.error('fetchArchivedStudents error:', error);
      return [];
    }
    const result = Array.isArray(data) ? data : [];
    console.log('fetchArchivedStudents: returning array of length:', result.length);
    return result;
  }
  console.log('fetchArchivedStudents: using localStorage fallback');
  const localData = readJson(LS_KEYS.students, []);
  console.log('fetchArchivedStudents: localStorage data length:', localData.length);
  return localData.filter(s => s.archived);
}

export async function getStudentByRfid(rfid) {
  const trimmedRfid = (rfid || '').toString().trim();
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.from('students').select('*').ilike('rfid', trimmedRfid + '%').maybeSingle();
    return { data: data || null, error: error || null };
  }
  const students = readJson(LS_KEYS.students, []);
  const found = students.find(s => (s.rfid || '').toString().trim().startsWith(trimmedRfid));
  return { data: found || null, error: null };
}

// RFID Scans History
export async function fetchAttendanceRecords() {
  const supabase = getSupabaseClient();
  if (supabase) {
    // First fetch rfid_scans_history records
    const { data: attendanceData, error: attendanceError } = await supabase
      .from('rfid_scans_history')
      .select('*')
      .order('timestamp', { ascending: true });

    if (attendanceError) {
      console.error('fetchAttendanceRecords error:', attendanceError);
      return [];
    }

    if (!Array.isArray(attendanceData) || attendanceData.length === 0) {
      return [];
    }

    // Get unique student IDs
    const studentIds = [...new Set(attendanceData.map(record => record.student_id).filter(id => id))];

    if (studentIds.length === 0) {
      return attendanceData;
    }

    // Fetch student data for these IDs
    const { data: studentsData, error: studentsError } = await supabase
      .from('students')
      .select('id, name, grade, student_number')
      .in('id', studentIds);

    if (studentsError) {
      console.error('fetchAttendanceRecords students error:', studentsError);
      return attendanceData; // Return attendance data without student info
    }

    // Create a map of student data for quick lookup
    const studentsMap = {};
    if (Array.isArray(studentsData)) {
      studentsData.forEach(student => {
        studentsMap[student.id] = student;
      });
    }

    // Merge attendance with student data
    const processedData = attendanceData.map(record => ({
      ...record,
      grade: studentsMap[record.student_id]?.grade || '',
      student_number: studentsMap[record.student_id]?.student_number || '',
      student_name: studentsMap[record.student_id]?.name || ''
    }));

    // Sort by grade (numerical order) from students table
    processedData.sort((a, b) => {
      const gradeA = parseInt(a.grade) || 0;
      const gradeB = parseInt(b.grade) || 0;
      return gradeA - gradeB;
    });

    return processedData;
  }
  return readJson(LS_KEYS.attendance, []);
}

export async function addAttendanceRecord(record) {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.from('rfid_scans_history').insert(record).select('*');
    if (error) throw error;
    return data || [];
  }
  const list = readJson(LS_KEYS.attendance, []);
  const toInsert = { id: uid(), timestamp: new Date().toISOString(), ...record };
  list.push(toInsert);
  writeJson(LS_KEYS.attendance, list);
  return [toInsert];
}

export async function getAttendanceByStudentAndDate(studentId, date) {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('rfid_scans_history')
      .select('*')
      .eq('student_id', studentId)
      .eq('date', date)
      .maybeSingle();
    if (error && error.code !== 'PGRST116') {
      console.error('getAttendanceByStudentAndDate error:', error);
    }
    return data || null;
  }
  const list = readJson(LS_KEYS.attendance, []);
  return list.find(r => String(r.student_id) === String(studentId) && r.date === date) || null;
}

// Notifications
export async function addNotification(notification) {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.from('student_sms').insert(notification).select('*');
    if (error) throw error;
    return data || [];
  }
  const list = readJson(LS_KEYS.notifications, []);
  const toInsert = { id: uid(), createdAt: new Date().toISOString(), ...notification };
  list.push(toInsert);
  writeJson(LS_KEYS.notifications, list);
  return [toInsert];
}

// Add notification and log into both student_sms and sms_history tables
export async function addNotificationWithHistory(notification) {
  const supabase = getSupabaseClient();
  const result = { student_sms: null, sms_history: null, errors: [] };
  if (supabase) {
    // Build student_sms payload — only allowed fields to avoid column issues
    const studentSmsPayload = {
      student_rfid: notification.student_rfid || null,
      student_name: notification.student_name || null,
      parent_phone: notification.parent_phone || null,
      message: notification.message || null,
      timestamp: notification.timestamp ? new Date(notification.timestamp).toISOString() : new Date().toISOString(),
      status: notification.status || 'sent'
    };

    try {
      const { data, error } = await supabase.from('student_sms').insert(studentSmsPayload).select('*');
      if (error) {
        console.error('addNotificationWithHistory: student_sms insert error', error);
        result.errors.push({ table: 'student_sms', error });
      } else {
        result.student_sms = data || [];
        console.log('addNotificationWithHistory: student_sms inserted', result.student_sms);
      }
    } catch (e) {
      console.error('addNotificationWithHistory: exception inserting into student_sms', e);
      result.errors.push({ table: 'student_sms', error: e });
    }

    try {
      // Build sms_history payload: requires student_id and date
      let studentId = notification.student_id || null;
      if (!studentId && notification.student_rfid) {
        // Try to look up student id by RFID
        try {
          const { data: studentData, error: studentError } = await supabase
            .from('students')
            .select('id, name, grade')
            .ilike('rfid', notification.student_rfid + '%')
            .maybeSingle();
          if (studentError) {
            console.warn('addNotificationWithHistory: failed to find student by rfid', studentError);
          }
          if (studentData && studentData.id) {
            studentId = studentData.id;
            // Allow denormalized student data for history
            notification.student_name = notification.student_name || studentData.name;
            notification.grade = notification.grade || studentData.grade;
          }
        } catch (lookupErr) {
          console.warn('addNotificationWithHistory: exception looking up student by rfid', lookupErr);
        }
      }

      const smsHistoryPayload = {
        student_id: studentId,
        student_name: notification.student_name || null,
        grade: notification.grade || null,
        parent_phone: notification.parent_phone || null,
        message: notification.message || null,
        date: notification.date || (notification.timestamp ? new Date(notification.timestamp).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
        status: notification.status || 'sent',
        sent_at: notification.timestamp ? new Date(notification.timestamp).toISOString() : new Date().toISOString()
      };

      const { data: historyData, error: historyError } = await supabase.from('sms_history').insert(smsHistoryPayload).select('*');
      if (historyError) {
        console.error('addNotificationWithHistory: sms_history insert error', historyError);
        result.errors.push({ table: 'sms_history', error: historyError });
      } else {
        result.sms_history = historyData || [];
        console.log('addNotificationWithHistory: sms_history inserted', result.sms_history);
      }
    } catch (e) {
      console.error('addNotificationWithHistory: exception inserting into sms_history', e);
      result.errors.push({ table: 'sms_history', error: e });
    }

    return result;
  }

  // Offline fallback: write to local storage for both notifications and sms_history keys
  const list = readJson(LS_KEYS.notifications, []);
  const toInsert = { id: uid(), createdAt: new Date().toISOString(), ...notification };
  list.push(toInsert);
  writeJson(LS_KEYS.notifications, list);

  const historyList = readJson(LS_KEYS.sms_history, []);
  const toInsertHistory = { id: uid(), createdAt: new Date().toISOString(), ...notification };
  historyList.push(toInsertHistory);
  writeJson(LS_KEYS.sms_history, historyList);

  return { student_sms: [toInsert], sms_history: [toInsertHistory], errors: [] };
}

// RFID Scans
export async function addRfidScan(scanData) {
  const supabase = getSupabaseClient();
  if (supabase) {
    console.log('addRfidScan: inserting scan data:', scanData);
    const { data, error } = await supabase.from('rfid_scans').insert(scanData).select('*');
    if (error) {
      console.error('addRfidScan error:', error);
      throw error;
    }
    console.log('addRfidScan: insert result:', data);
    return data || [];
  }
  // For localStorage, we could store in a separate key, but since we're centralizing to Supabase, return empty
  return [];
}

export async function fetchNewRfidScans(lastScanId = 0) {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      // Try using id column first (as per schema)
      const { data, error } = await supabase
        .from('rfid_scans')
        .select('*')
        .eq('processed', false)
        .gt('id', lastScanId)
        .order('id', { ascending: true });

      if (error && error.code === '42703') {
        // Column doesn't exist, fallback to created_at ordering
        console.warn('id column not found in rfid_scans, using created_at ordering');
        const { data: fallbackData, error: fallbackError } = await supabase
          .from('rfid_scans')
          .select('*')
          .eq('processed', false)
          .order('created_at', { ascending: true });

        if (fallbackError) {
          console.error('fetchNewRfidScans fallback error:', fallbackError);
          return [];
        }
        return Array.isArray(fallbackData) ? fallbackData : [];
      }

      if (error) {
        console.error('fetchNewRfidScans error:', error);
        return [];
      }
      return Array.isArray(data) ? data : [];
    } catch (e) {
      console.error('fetchNewRfidScans exception:', e);
      return [];
    }
  }
  return [];
}

export async function markRfidScanProcessed(scanId, scanData = null) {
  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      let query = supabase
        .from('rfid_scans')
        .update({ processed: true })
        .select('*');

      // Try using id column first if available
      if (scanId && scanId !== 'undefined' && scanId !== 'null') {
        query = query.eq('id', scanId);
      } else if (scanData) {
        // Fallback to rfid_tag and scanned_at for unique identification
        query = query
          .eq('rfid_tag', scanData.rfid_tag)
          .eq('scanned_at', scanData.scanned_at);
      } else {
        console.error('markRfidScanProcessed: No valid identifier provided');
        return [];
      }

      const { data, error } = await query;

      if (error) {
        console.error('markRfidScanProcessed error:', error);
        return [];
      }

      return data || [];
    } catch (e) {
      console.error('markRfidScanProcessed exception:', e);
      return [];
    }
  }
  return [];
}

// Fetch RFID scans for today
export async function fetchTodaysRfidScans() {
  const supabase = getSupabaseClient();
  if (supabase) {
    const today = new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('rfid_scans')
      .select('*')
      .gte('scanned_at', today + 'T00:00:00')
      .lte('scanned_at', today + 'T23:59:59')
      .order('scanned_at', { ascending: false });
    if (error) {
      console.error('fetchTodaysRfidScans error:', error);
      return [];
    }
    return Array.isArray(data) ? data : [];
  }
  return [];
}

// Fetch attendance history from rfid_scans_history table
export async function fetchAttendanceHistory() {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase
      .from('rfid_scans')
      .select('*')
      .order('scanned_at', { ascending: false });
    if (error) {
      console.error('fetchAttendanceHistory error:', error);
      return [];
    }
    return Array.isArray(data) ? data : [];
  }
  return readJson(LS_KEYS.attendance, []);
}

// Fetch all notifications from student_sms
export async function fetchNotifications() {
  const supabase = getSupabaseClient();
  if (supabase) {
    const { data, error } = await supabase.from('student_sms').select('*').order('timestamp', { ascending: false });
    if (error) {
      console.error('fetchNotifications error:', error);
      return [];
    }
    return Array.isArray(data) ? data : [];
  }
  return readJson(LS_KEYS.notifications, []);
}

// Fetch all SMS history from sms_history table
export async function fetchSmsHistory() {
  const supabase = getSupabaseClient();
  if (supabase) {
    // First fetch SMS history data
    const { data: smsData, error: smsError } = await supabase
      .from('sms_history')
      .select('*')
      .order('sent_at', { ascending: false });

    if (smsError) {
      console.error('fetchSmsHistory error:', smsError);
      return [];
    }

    if (!Array.isArray(smsData) || smsData.length === 0) {
      return [];
    }

    // Get unique student IDs that have RFID data needed
    const studentIds = [...new Set(smsData.map(record => record.student_id).filter(id => id))];

    let rfidMap = {};
    if (studentIds.length > 0) {
      // Fetch RFID data for these students
      const { data: studentData, error: studentError } = await supabase
        .from('students')
        .select('id, rfid')
        .in('id', studentIds);

      if (!studentError && Array.isArray(studentData)) {
        studentData.forEach(student => {
          rfidMap[student.id] = student.rfid;
        });
      }
    }

    // Transform data to match expected format
    const transformedData = smsData.map(item => ({
      ...item,
      student_rfid: rfidMap[item.student_id] || 'N/A',
      timestamp: item.sent_at
    }));

    return transformedData;
  }
  return readJson(LS_KEYS.sms_history, []);
}



// Process all unprocessed RFID scans into attendance records
export async function processAllRfidScansToAttendance() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    console.warn('Supabase client not available for processing RFID scans');
    return { success: false, message: 'Database not available' };
  }

  try {
    console.log('Starting to process RFID scans to attendance records...');

    // Get all unprocessed RFID scans
    const { data: unprocessedScans, error: fetchError } = await supabase
      .from('rfid_scans')
      .select('*')
      .eq('processed', false)
      .order('scanned_at', { ascending: true });

    if (fetchError) {
      console.error('Error fetching unprocessed RFID scans:', fetchError);
      return { success: false, message: 'Failed to fetch RFID scans' };
    }

    if (!unprocessedScans || unprocessedScans.length === 0) {
      console.log('No unprocessed RFID scans found');
      return { success: true, message: 'No unprocessed scans to process', processed: 0 };
    }

    console.log(`Found ${unprocessedScans.length} unprocessed RFID scans`);

    let processedCount = 0;
    let skippedCount = 0;

    // Process each scan
    for (const scan of unprocessedScans) {
      try {
        // Find student by RFID tag
        const { data: student, error: studentError } = await supabase
          .from('students')
          .select('*')
          .ilike('rfid', scan.rfid_tag.trim() + '%')
          .maybeSingle();

        if (studentError || !student) {
          console.log(`No student found for RFID: ${scan.rfid_tag}, skipping...`);
          skippedCount++;
          continue;
        }

        // Check if attendance already exists for this student on this date
        const scanDate = systemClock.getDateFromTimestamp(scan.scanned_at);
        const { data: existingAttendance, error: attendanceCheckError } = await supabase
          .from('rfid_scans_history')
          .select('id')
          .eq('student_id', student.id)
          .eq('date', scanDate)
          .maybeSingle();

        if (attendanceCheckError) {
          console.error('Error checking existing attendance:', attendanceCheckError);
          continue;
        }

        if (existingAttendance) {
          console.log(`Attendance already exists for student ${student.name} on ${scanDate}, skipping...`);
          skippedCount++;
          continue;
        }

        // Determine attendance status based on scan time
        const scanTime = new Date(scan.scanned_at);
        const scanHour = scanTime.getHours();
        const scanMinute = scanTime.getMinutes();
        const attendanceStatus = (scanHour < 8 || (scanHour === 8 && scanMinute <= 0)) ? 'present' : 'late';

        // Create attendance record
        const attendanceRecord = {
          student_id: student.id,
          rfid_tag: scan.rfid_tag,
          date: scanDate,
          status: attendanceStatus,
          grade: student.grade || '',
          student_name: student.name,
          time: new Date(scan.scanned_at).toLocaleTimeString()
        };

        console.log('Creating attendance record:', attendanceRecord);

        // Insert attendance record
        const { error: insertError } = await supabase
          .from('rfid_scans_history')
          .insert(attendanceRecord);

        if (insertError) {
          console.error('Error inserting attendance record:', insertError);
          // Check if it's a unique constraint violation (attendance already exists)
          if (insertError.code === '23505') {
            console.log('Attendance record already exists, skipping...');
            skippedCount++;
          }
          continue;
        }

        // Mark RFID scan as processed
        const { error: updateError } = await supabase
          .from('rfid_scans')
          .update({ processed: true })
          .eq('id', scan.id);

        if (updateError) {
          console.error('Error marking RFID scan as processed:', updateError);
        } else {
          processedCount++;
          console.log(`Successfully processed attendance for ${student.name} (${attendanceStatus})`);
        }

      } catch (scanError) {
        console.error('Error processing individual scan:', scanError);
        skippedCount++;
      }
    }

    const result = {
      success: true,
      message: `Processed ${processedCount} RFID scans, skipped ${skippedCount}`,
      processed: processedCount,
      skipped: skippedCount
    };

    console.log('RFID scan processing completed:', result);
    return result;

  } catch (error) {
    console.error('Error in processAllRfidScansToAttendance:', error);
    return { success: false, message: error.message };
  }
}

// Clear all processed RFID scans from the rfid_scans table
export async function clearProcessedRfidScans() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    console.warn('Supabase client not available for clearing RFID scans');
    return { success: false, message: 'Database not available' };
  }

  try {
    console.log('Starting to clear processed RFID scans...');

    // Count processed scans before deletion
    const { count: processedCount, error: countError } = await supabase
      .from('rfid_scans')
      .select('*', { count: 'exact', head: true })
      .eq('processed', true);

    if (countError) {
      console.error('Error counting processed scans:', countError);
      return { success: false, message: 'Failed to count processed scans' };
    }

    if (processedCount === 0) {
      console.log('No processed RFID scans to clear');
      return { success: true, message: 'No processed scans to clear', deleted: 0 };
    }

    console.log(`Found ${processedCount} processed RFID scans to clear`);

    // Delete all processed scans
    const { error: deleteError } = await supabase
      .from('rfid_scans')
      .delete()
      .eq('processed', true);

    if (deleteError) {
      console.error('Error clearing processed RFID scans:', deleteError);
      return { success: false, message: 'Failed to clear processed scans' };
    }

    const result = {
      success: true,
      message: `Successfully cleared ${processedCount} processed RFID scans`,
      deleted: processedCount
    };

    console.log('RFID scan clearing completed:', result);
    return result;

  } catch (error) {
    console.error('Error in clearProcessedRfidScans:', error);
    return { success: false, message: error.message };
  }
}

// Clear all RFID scans from the rfid_scans table and all SMS from student_sms table
export async function clearAllRfidScans() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    console.warn('Supabase client not available for clearing RFID scans and SMS');
    return { success: false, message: 'Database not available' };
  }

  try {
    console.log('Starting to clear all RFID scans and SMS...');

    // Count all scans before deletion
    const { count: rfidCount, error: rfidCountError } = await supabase
      .from('rfid_scans')
      .select('*', { count: 'exact', head: true });

    if (rfidCountError) {
      console.error('Error counting RFID scans:', rfidCountError);
      return { success: false, message: 'Failed to count RFID scans' };
    }

    // Count all SMS before deletion
    const { count: smsCount, error: smsCountError } = await supabase
      .from('student_sms')
      .select('*', { count: 'exact', head: true });

    if (smsCountError) {
      console.error('Error counting SMS:', smsCountError);
      return { success: false, message: 'Failed to count SMS' };
    }

    if (rfidCount === 0 && smsCount === 0) {
      console.log('No RFID scans or SMS to clear');
      return { success: true, message: 'No scans or SMS to clear', deleted: 0 };
    }

    console.log(`Found ${rfidCount} RFID scans and ${smsCount} SMS to clear`);

    let deletedRfid = 0;
    let deletedSms = 0;

    // Delete all RFID scans
    if (rfidCount > 0) {
      const { error: rfidDeleteError } = await supabase
        .from('rfid_scans')
        .delete()
        .neq('id', 0); // Delete all records (id != 0 will match all since id is auto-increment)

      if (rfidDeleteError) {
        console.error('Error clearing all RFID scans:', rfidDeleteError);
        return { success: false, message: 'Failed to clear all RFID scans' };
      }
      deletedRfid = rfidCount;
    }

    // Delete all SMS
    if (smsCount > 0) {
      const { error: smsDeleteError } = await supabase
        .from('student_sms')
        .delete()
        .neq('id', 0); // Delete all records

      if (smsDeleteError) {
        console.error('Error clearing all SMS:', smsDeleteError);
        return { success: false, message: 'Failed to clear all SMS' };
      }
      deletedSms = smsCount;
    }

    const result = {
      success: true,
      message: `Successfully cleared ${deletedRfid} RFID scans and ${deletedSms} SMS`,
      deleted: deletedRfid + deletedSms
    };

    console.log('RFID scan and SMS clearing completed:', result);
    return result;

  } catch (error) {
    console.error('Error in clearAllRfidScans:', error);
    return { success: false, message: error.message };
  }
}



// Send SMS via test_arduino_comm.js server
export async function sendSMS(phoneNumber, message) {
  try {
    const response = await fetch('http://localhost:3002/api/sms/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phoneNumber: phoneNumber,
        message: message
      })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || 'SMS send failed');
    }

    return result;
  } catch (error) {
    console.error('Error sending SMS:', error);
    throw error;
  }
}

// Default export object for convenience
const ApiService = {
  fetchStudents,
  fetchArchivedStudents,
  fetchAttendanceRecords,
  getStudentByRfid,
  addAttendanceRecord,
  addNotification,
  addNotificationWithHistory,
  fetchNotifications,
  fetchSmsHistory,
  getAttendanceByStudentAndDate,
  addStudent,
  updateStudent,
  archiveStudent,
  unarchiveStudent,
  deleteStudent,
  addRfidScan,
  fetchNewRfidScans,
  markRfidScanProcessed,
  fetchTodaysRfidScans,
  fetchAttendanceHistory,
  processAllRfidScansToAttendance,
  clearProcessedRfidScans,
  clearAllRfidScans,
  sendSMS,

};

// Attach to window for non-module consumers as well
if (typeof window !== 'undefined') {
  window.ApiService = ApiService;
}

export default ApiService;
