/**
 * 取宿主的远程命名空间服务。0.4.0 起服务键是 remote:<名>，更早是 remote.<名>；
 * 不写进插件的 inject：依赖一个当前宿主没有的键，插件会一直停在等待状态。
 */
export function remoteService(ctx: any, name: string): any {
  if (typeof ctx?.get !== 'function') return ctx?.remote?.[name]
  return ctx.get('remote:' + name) ?? ctx.get('remote.' + name)
}
