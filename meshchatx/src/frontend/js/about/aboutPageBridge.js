// SPDX-License-Identifier: 0BSD

export const aboutPageMethodImpl = {
    scheduleRestoreRelaunch() {},
    restoreFromSnapshot() {},
};
export const aboutPageStaticMethods = {
    scheduleRestoreRelaunch(...args) {
        return aboutPageMethodImpl.scheduleRestoreRelaunch(...args);
    },
    restoreFromSnapshot(...args) {
        return aboutPageMethodImpl.restoreFromSnapshot(...args);
    },
};
