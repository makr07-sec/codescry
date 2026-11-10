; Codescry NSIS installer hooks (tauri.conf.json -> bundle.windows.nsis.installerHooks).
;
; PREINSTALL: close a running Codescry before its files are replaced.
;
; Tauri's installer checks for a running app right after this hook and, when
; the setup is started by hand, stops with an "OK to close it?" box. Someone who
; started the setup wants the new version, so the app is closed here without
; asking — the same thing the installer already does on its own in passive mode,
; which is how the in-app update runs it. The stock check still follows: if the
; app could not be closed, it says so instead of failing half-way.
;
; The calls mirror Tauri's own CheckIfAppIsRunning macro (Restart Manager:
; register the main binary, ask who holds it, shut those processes down).
!macro NSIS_HOOK_PREINSTALL
  !insertmacro RestartManager_StartSession $R0
  ${If} $R0 != ""
    !insertmacro RestartManager_RegisterFile $R0 "$INSTDIR\${MAINBINARYNAME}.exe"
    ${If} $0 = 0
      System::Call 'RSTRTMGR::RmGetList(p R0, *i .r1, *i .r2, p 0, *i .r3) i .r0'
      ; ERROR_SUCCESS: nobody holds the file. ERROR_MORE_DATA: the app is running.
      ${If} $0 = ${ERROR_MORE_DATA}
        DetailPrint "Closing ${PRODUCTNAME} to update it"
        System::Call 'RSTRTMGR::RmShutdown(p R0, i ${RmForceShutdown}, p 0) i .r0'
      ${EndIf}
    ${EndIf}
    !insertmacro RestartManager_EndSession $R0
  ${EndIf}
!macroend
