
import globals from 'globals'
const rules={'no-undef':'error','no-redeclare':'error','no-const-assign':'error','no-duplicate-case':'error','no-unreachable':'error','no-dupe-keys':'error','no-dupe-args':'error','no-fallthrough':'error','no-self-assign':'error','no-unexpected-multiline':'error','no-unused-vars':['error',{args:'none',caughtErrors:'none',varsIgnorePattern:'^_'}]}
export default [
 {files:['src/**/*.js'],languageOptions:{globals:{...globals.browser,__IMPORT_WORKER__:'readonly',__VERSION__:'readonly',__PROJECT_URL__:'readonly',__BRAND__:'readonly',Office:'readonly'}},rules},
 {files:['server/**/*.mjs','tests/**/*.mjs','tools/**/*.mjs'],languageOptions:{globals:{...globals.node,...globals.browser}},rules}]
