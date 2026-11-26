window.__ModuleLoader__.load({
  id: '@dsh-local/multi-workspace-picker',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    var React = require('react')
    var ReactDOM = require('react-dom')
    var h = React.createElement
    var useState = React.useState
    var useCallback = React.useCallback
    var useRef = React.useRef
    var useEffect = React.useEffect

    var LOCALE_NS = '@dsh-local/multi-workspace-picker'
    // Relative to the document base; matches the shipped plugin-market detail
    // route (`api/plugin-market/detail-file`). The Host registers it under
    // `/api/...` on the same web server.
    var CREATE_ROUTE = 'api/multi-workspace-picker/create'
    var HOLES = [
      'conversation.hero.workspace.directoryFlow',
      'sidebar.workspaces.directoryFlow',
      'workspace.picker.directoryFlow'
    ]

    var DICTS = {
      zh: {
        title: '新建项目工作区',
        nameLabel: '项目名称',
        namePlaceholder: '输入项目名称',
        foldersLabel: '源文件夹',
        addFolder: '添加文件夹',
        emptyFolders: '尚未添加源文件夹。点击下方按钮选择。',
        remove: '移除',
        removeFolder: '移除文件夹',
        cancel: '取消',
        create: '创建项目工作区',
        creating: '正在创建…',
        pickFailed: '选择已取消或失败。',
        createFailed: '创建失败。',
        duplicateFolder: '该文件夹已添加。'
      },
      en: {
        title: 'New Project Workspace',
        nameLabel: 'Project name',
        namePlaceholder: 'Enter a project name',
        foldersLabel: 'Source folders',
        addFolder: 'Add folder',
        emptyFolders: 'No source folders yet. Click the button below to choose.',
        remove: 'Remove',
        removeFolder: 'Remove folder',
        cancel: 'Cancel',
        create: 'Create project workspace',
        creating: 'Creating…',
        pickFailed: 'Selection cancelled or failed.',
        createFailed: 'Creation failed.',
        duplicateFolder: 'That folder is already added.'
      }
    }

    var CSS = '' +
      '.mwp-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-scrim,rgba(0,0,0,.45))}' +
      '.mwp-dialog{box-sizing:border-box;width:min(560px,92vw);max-height:82vh;display:flex;flex-direction:column;overflow:hidden;border-radius:var(--dsw-radius-md,10px);border:.5px solid var(--dsw-alias-border-l2,#ddd);background:var(--dsw-alias-bg-body,#fff);color:var(--dsw-alias-label-primary,#111);box-shadow:0 12px 40px rgba(0,0,0,.25)}' +
      '.mwp-head{padding:16px 20px;border-bottom:.5px solid var(--dsw-alias-border-l3,#eee)}' +
      '.mwp-title{margin:0;font-size:16px;font-weight:600}' +
      '.mwp-body{padding:16px 20px;overflow:auto}' +
      '.mwp-label{display:block;font-size:13px;font-weight:500;margin-bottom:6px}' +
      '.mwp-input{box-sizing:border-box;width:100%;padding:7px 9px;border:.5px solid var(--dsw-alias-border-l2,#ddd);border-radius:6px;background:var(--dsw-alias-bg-body,#fff);color:inherit;font-size:14px;margin-bottom:16px}' +
      '.mwp-folders{display:flex;flex-direction:column;gap:6px;min-height:60px;max-height:240px;overflow:auto}' +
      '.mwp-folder{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:6px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.05));font-size:13px}' +
      '.mwp-folder-path{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;direction:ltr;text-align:left}' +
      '.mwp-empty{padding:16px;text-align:center;opacity:.6;font-size:13px;border:.5px dashed var(--dsw-alias-border-l2,#ddd);border-radius:6px}' +
      '.mwp-msg{padding:8px 20px;color:var(--dsw-alias-red,#ff4d4f);font-size:13px}' +
      '.mwp-foot{display:flex;align-items:center;gap:8px;padding:12px 20px;border-top:.5px solid var(--dsw-alias-border-l3,#eee)}' +
      '.mwp-foot .mwp-spacer{flex:1}' +
      '.mwp-btn{padding:6px 12px;border:.5px solid var(--dsw-alias-border-l2,#ddd);border-radius:6px;background:var(--dsw-alias-fill-l2,rgba(0,0,0,.06));color:inherit;cursor:pointer;font-size:13px}' +
      '.mwp-btn.mwp-primary{background:var(--dsw-alias-primary,#1677ff);border-color:var(--dsw-alias-primary,#1677ff);color:#fff}' +
      '.mwp-btn:disabled{opacity:.5;cursor:not-allowed}'

    function ProjectFlow(props) {
      var pickDirectory = props.pickDirectory
      var createProject = props.createProject
      var t = props.t

      var nameState = useState('')
      var name = nameState[0], setName = nameState[1]
      var foldersState = useState([])
      var folders = foldersState[0], setFolders = foldersState[1]
      var foldersRef = useRef([])
      var errorState = useState('')
      var error = errorState[0], setError = errorState[1]
      var creatingState = useState(false)
      var creating = creatingState[0], setCreating = creatingState[1]
      var addRef = useRef(false)

      // Reset the draft each time the owner reopens the flow (the component
      // stays mounted while closed because it returns null).
      useEffect(function () {
        if (!props.open) return
        setName('')
        foldersRef.current = []
        setFolders([])
        setError('')
        setCreating(false)
      }, [props.open])

      var addFolder = useCallback(function () {
        if (addRef.current) return
        addRef.current = true
        setError('')
        Promise.resolve(pickDirectory()).then(function (picked) {
          if (!picked) return
          var current = foldersRef.current || []
          if (current.some(function (f) { return f.toLowerCase() === picked.toLowerCase() })) {
            setError(t('duplicateFolder'))
            return
          }
          var next = current.concat([picked])
          foldersRef.current = next
          setFolders(next)
        }).catch(function (err) {
          setError(String((err && err.message) || err || t('pickFailed')))
        }).then(function () { addRef.current = false })
      }, [pickDirectory, t])

      function removeFolder(index) {
        var next = (foldersRef.current || []).filter(function (_, i) { return i !== index })
        foldersRef.current = next
        setFolders(next)
      }

      function confirm() {
        if (!name.trim() || folders.length === 0 || creating) return
        setCreating(true)
        setError('')
        createProject(name.trim(), folders).then(function (result) {
          if (!result || typeof result.path !== 'string' || result.path === '') {
            throw new Error(t('createFailed'))
          }
          props.onPicked(result.path)
        }).catch(function (err) {
          var msg = String((err && err.message) || err || t('createFailed'))
          setError(msg)
          // The owner's `busy` flag is cleared on onError; without this the
          // owner would stay busy forever after a failed creation.
          props.onError(msg)
        }).then(function () { setCreating(false) })
      }

      if (!props.open) return null
      var overlay = h('div', { className: 'mwp-overlay' },
        h('style', null, CSS),
        h('div', { className: 'mwp-dialog', role: 'dialog', 'aria-modal': 'true',
          'aria-labelledby': 'mwp-title' },
          h('div', { className: 'mwp-head' },
            h('h2', { id: 'mwp-title', className: 'mwp-title' }, t('title'))),
          h('div', { className: 'mwp-body' },
            h('label', { className: 'mwp-label', htmlFor: 'mwp-name' }, t('nameLabel')),
            h('input', { id: 'mwp-name', className: 'mwp-input', value: name,
              placeholder: t('namePlaceholder'),
              onChange: function (ev) { setName(ev.target.value) } }),
            h('span', { className: 'mwp-label' }, t('foldersLabel')),
            h('div', { className: 'mwp-folders' },
              folders.length === 0
                ? h('div', { className: 'mwp-empty' }, t('emptyFolders'))
                : folders.map(function (folder, i) {
                    return h('div', { key: folder, className: 'mwp-folder' },
                      h('span', { className: 'mwp-folder-path', title: folder }, folder),
                      h('button', { type: 'button', className: 'mwp-btn',
                        'aria-label': t('removeFolder'), disabled: creating,
                        onClick: function () { removeFolder(i) } },
                        t('remove')))
                  })),
            h('div', { className: 'mwp-foot' },
              h('button', { type: 'button', className: 'mwp-btn', onClick: addFolder,
                disabled: creating }, t('addFolder')),
              h('span', { className: 'mwp-spacer' }),
              h('button', { type: 'button', className: 'mwp-btn',
                onClick: props.onCancel, disabled: creating }, t('cancel')),
              h('button', { type: 'button', className: 'mwp-btn mwp-primary',
                disabled: !name.trim() || folders.length === 0 || creating,
                onClick: confirm },
                creating ? t('creating') : t('create')))),
          error ? h('div', { className: 'mwp-msg', role: 'alert' }, error) : null
        )
      )
      // The dialog is rendered into a body-level portal so a sidebar-hosted
      // directoryFlow owner cannot clip the fixed overlay (overflow/scroll
      // containers on the sidebar). Shipped approval/attachment panels use the
      // same ReactDOM.createPortal pattern.
      if (typeof document === 'undefined' || !document.body) return overlay
      return ReactDOM.createPortal(overlay, document.body)
    }

    var inject = ['slots', 'uiWorkspace', 'locale']

    function apply(ctx) {
      ctx.effect(function () {
        var disposers = []
        var dictionaries = [['zh', DICTS.zh], ['en', DICTS.en]]
        try {
          for (var i = 0; i < dictionaries.length; i++) {
            disposers.push(ctx.locale.register(LOCALE_NS, dictionaries[i][0], dictionaries[i][1]))
          }
        } catch (error) {
          for (var j = disposers.length - 1; j >= 0; j--) disposers[j]()
          throw error
        }
        return function () { for (var k = 0; k < disposers.length; k++) disposers[k]() }
      }, 'multi-workspace-picker: dialog dictionaries')

      var injected = function () { return {
        pickDirectory: function () { return ctx.uiWorkspace.pickDirectory() },
        createProject: function (name, folders) {
          return fetch(CREATE_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name: name, folders: folders })
          }).then(function (response) {
            return response.json().catch(function () { return {} }).then(function (body) {
              if (!response.ok) throw new Error((body && body.error) || ('HTTP ' + response.status))
              return body
            })
          })
        },
        t: ctx.locale.bind(LOCALE_NS)
      } }

      ctx.slots.inject(HOLES[0], function () {
        return ctx.slots.inject(HOLES[1], function () {
          return ctx.slots.inject(HOLES[2], function* () {
            yield ctx.slots.register({ name: HOLES[0], inject: injected }, ProjectFlow)
            yield ctx.slots.register({ name: HOLES[1], inject: injected }, ProjectFlow)
            yield ctx.slots.register({ name: HOLES[2], inject: injected }, ProjectFlow)
          })
        })
      })
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  }
})
