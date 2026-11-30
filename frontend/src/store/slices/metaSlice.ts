import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import {
  LeaveTypeItem,
  metaService,
  SystemEnums,
} from '../../services/metaService';

interface MetaState {
  enums: SystemEnums | null;
  leaveTypes: LeaveTypeItem[];
  loaded: boolean;
  loading: boolean;
}

const initialState: MetaState = {
  enums: null,
  leaveTypes: [],
  loaded: false,
  loading: false,
};

export const fetchSystemMeta = createAsyncThunk('meta/fetchAll', async () => {
  const [enums, leaveTypes] = await Promise.all([
    metaService.getEnums(),
    metaService.getLeaveTypes(),
  ]);
  return { enums, leaveTypes };
});

const metaSlice = createSlice({
  name: 'meta',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSystemMeta.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchSystemMeta.fulfilled, (state, action) => {
        state.enums = action.payload.enums;
        state.leaveTypes = action.payload.leaveTypes;
        state.loaded = true;
        state.loading = false;
      })
      .addCase(fetchSystemMeta.rejected, (state) => {
        state.loading = false;
      });
  },
});

export default metaSlice.reducer;
