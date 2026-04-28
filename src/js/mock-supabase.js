// Mock Supabase Client using localStorage
import { initializeMockData } from './static-data.js';

initializeMockData();

const LS_PREFIX = 'app.';

class MockQueryBuilder {
    constructor(table) {
        this.table = table;
        this.data = JSON.parse(localStorage.getItem(LS_PREFIX + table) || '[]');
        this.filters = [];
        this.orderConfig = null;
        this.limitCount = null;
    }

    select(columns = '*') {
        return this;
    }

    eq(column, value) {
        this.filters.push(item => item[column] == value);
        return this;
    }

    neq(column, value) {
        this.filters.push(item => item[column] != value);
        return this;
    }

    gt(column, value) {
        this.filters.push(item => item[column] > value);
        return this;
    }

    gte(column, value) {
        this.filters.push(item => item[column] >= value);
        return this;
    }

    lte(column, value) {
        this.filters.push(item => item[column] <= value);
        return this;
    }

    in(column, values) {
        this.filters.push(item => values.includes(item[column]));
        return this;
    }

    ilike(column, pattern) {
        const regex = new RegExp('^' + pattern.replace('%', '.*') + '$', 'i');
        this.filters.push(item => regex.test(item[column]));
        return this;
    }

    order(column, { ascending = true } = {}) {
        this.orderConfig = { column, ascending };
        return this;
    }

    limit(count) {
        this.limitCount = count;
        return this;
    }

    async maybeSingle() {
        const results = this._execute();
        return { data: results[0] || null, error: null };
    }

    async single() {
        const results = this._execute();
        if (results.length === 0) return { data: null, error: { message: 'Not found', code: 'PGRST116' } };
        return { data: results[0], error: null };
    }

    _execute() {
        let results = this.data.filter(item => this.filters.every(f => f(item)));
        
        if (this.orderConfig) {
            results.sort((a, b) => {
                const valA = a[this.orderConfig.column];
                const valB = b[this.orderConfig.column];
                if (valA < valB) return this.orderConfig.ascending ? -1 : 1;
                if (valA > valB) return this.orderConfig.ascending ? 1 : -1;
                return 0;
            });
        }

        if (this.limitCount !== null) {
            results = results.slice(0, this.limitCount);
        }

        return results;
    }

    async then(resolve) {
        const results = this._execute();
        resolve({ data: results, error: null });
    }

    // Insert
    async insert(records) {
        const newRecords = Array.isArray(records) ? records : [records];
        const processed = newRecords.map(r => ({
            id: Math.random().toString(36).substr(2, 9),
            created_at: new Date().toISOString(),
            ...r
        }));
        
        this.data.push(...processed);
        this._save();
        
        return { 
            data: processed, 
            error: null,
            select: () => Promise.resolve({ data: processed, error: null })
        };
    }

    // Update
    async update(updates) {
        const results = this._execute();
        results.forEach(item => {
            Object.assign(item, updates);
        });
        this._save();
        return { 
            data: results, 
            error: null,
            select: () => Promise.resolve({ data: results, error: null })
        };
    }

    // Delete
    async delete() {
        const toDelete = this._execute();
        const toDeleteIds = new Set(toDelete.map(item => item.id));
        this.data = this.data.filter(item => !toDeleteIds.has(item.id));
        this._save();
        return { 
            data: toDelete, 
            error: null,
            select: () => Promise.resolve({ data: toDelete, error: null })
        };
    }

    _save() {
        localStorage.setItem(LS_PREFIX + this.table, JSON.stringify(this.data));
    }
}

export const mockSupabase = {
    from: (table) => new MockQueryBuilder(table),
    auth: {
        getUser: () => ({ data: { user: null }, error: null }),
        signOut: () => Promise.resolve({ error: null })
    },
    storage: {
        from: () => ({
            upload: () => Promise.resolve({ data: { path: 'mock-path' }, error: null }),
            getPublicUrl: () => ({ data: { publicUrl: 'https://via.placeholder.com/150' } })
        })
    },
    channel: (name) => ({
        on: function() { return this; },
        subscribe: () => ({ unsubscribe: () => {} })
    })
};

