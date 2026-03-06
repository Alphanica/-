App({
  globalData: {
    userInfo: null,
    records: [],
    deviceFields: [
      { key: 'deviceName', label: '设备名称', required: true },
      { key: 'model', label: '型号', required: false },
      { key: 'serialNumber', label: '序列号', required: true },
      { key: 'imei', label: 'IMEI', required: false },
      { key: 'meid', label: 'MEID', required: false },
      { key: 'systemVersion', label: '系统版本', required: false },
      { key: 'storage', label: '存储容量', required: false },
      { key: 'color', label: '颜色', required: false },
      { key: 'owner', label: '持有人', required: true },
      { key: 'seizureTime', label: '扣押时间', required: true },
      { key: 'seizureLocation', label: '扣押地点', required: false },
      { key: 'remarks', label: '备注', required: false }
    ]
  },

  onLaunch() {
    console.log('App Launch')
    this.initStorage()
  },

  onShow() {
    console.log('App Show')
  },

  onHide() {
    console.log('App Hide')
  },

  // 初始化本地存储
  initStorage() {
    const records = wx.getStorageSync('seizureRecords')
    if (!records) {
      wx.setStorageSync('seizureRecords', [])
    }
  },

  // 获取记录列表
  getRecords() {
    return wx.getStorageSync('seizureRecords') || []
  },

  // 保存记录
  saveRecord(record) {
    const records = this.getRecords()
    record.id = record.id || 'local_' + Date.now()
    record.createTime = record.createTime || new Date().toISOString()
    records.unshift(record)
    wx.setStorageSync('seizureRecords', records)
    return record
  },

  // 更新记录
  updateRecord(id, data) {
    const records = this.getRecords()
    const index = records.findIndex(r => r.id === id)
    if (index !== -1) {
      records[index] = { ...records[index], ...data, updateTime: new Date().toISOString() }
      wx.setStorageSync('seizureRecords', records)
      return true
    }
    return false
  },

  // 删除记录
  deleteRecord(id) {
    const records = this.getRecords()
    const filtered = records.filter(r => r.id !== id)
    wx.setStorageSync('seizureRecords', filtered)
    return true
  },

  // 获取单条记录
  getRecordById(id) {
    const records = this.getRecords()
    return records.find(r => r.id === id)
  }
})
