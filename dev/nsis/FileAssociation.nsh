; Replaces electron-builder's templates/nsis/include/FileAssociation.nsh (same macro names and arguments).
; ZN Viewer is offered under "Open with" and becomes the default only for a file type that no program has claimed yet
; (.czi, .nd2, .lif, ... on most computers). An existing default, such as the one for .tif, is never changed.
; The command is written here with quotation marks around the program: electron-builder's own COMMAND has none.
; SHELL_CONTEXT is the machine for "all users" and the user's own part of the registry otherwise.

!macro APP_ASSOCIATE EXT FILECLASS DESCRIPTION ICON COMMANDTEXT COMMAND
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}" "" `${DESCRIPTION}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\DefaultIcon" "" `${ICON}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell" "" "open"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open" "" `${COMMANDTEXT}`
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open" "FriendlyAppName" "${PRODUCT_NAME}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\${FILECLASS}\shell\open\command" "" `"$appExe" "%1"`
  WriteRegStr SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${FILECLASS}" ""

  ; Uninstalling 2.8.3 or older can leave an empty default, which hides the one of the computer: remove it
  ReadRegStr $R0 SHELL_CONTEXT "Software\Classes\.${EXT}" ""
  StrCmp $R0 "" 0 +2
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}" ""
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}" "Microscope image_backup"

  ; HKCR shows the settings of the computer and of the user together
  ReadRegStr $R0 HKCR ".${EXT}" ""
  StrCmp $R0 "" 0 +4
    StrCmp "${EXT}" "tif" +3
      StrCmp "${EXT}" "tiff" +2
        WriteRegStr SHELL_CONTEXT "Software\Classes\.${EXT}" "" "${FILECLASS}"
!macroend

; A key that holds nothing any more, neither values nor other keys, is taken away as well
!macro ZN_DROP_EMPTY_KEY KEY
  EnumRegKey $R0 SHELL_CONTEXT "${KEY}" 0
  StrCmp $R0 "" 0 +6
    ReadRegStr $R0 SHELL_CONTEXT "${KEY}" ""
    StrCmp $R0 "" 0 +4
      EnumRegValue $R0 SHELL_CONTEXT "${KEY}" 0
      StrCmp $R0 "" 0 +2
        DeleteRegKey SHELL_CONTEXT "${KEY}"
!macroend

!macro APP_UNASSOCIATE EXT FILECLASS
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}\OpenWithProgids" "${FILECLASS}"
  ReadRegStr $R0 SHELL_CONTEXT "Software\Classes\.${EXT}" ""
  StrCmp $R0 "${FILECLASS}" 0 +2
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.${EXT}" ""
  DeleteRegKey SHELL_CONTEXT "Software\Classes\${FILECLASS}"
  !insertmacro ZN_DROP_EMPTY_KEY "Software\Classes\.${EXT}\OpenWithProgids"
  !insertmacro ZN_DROP_EMPTY_KEY "Software\Classes\.${EXT}"
!macroend
