const { validateDeviceInfo } = require('../../utils/parser.js')

// 生成CSV文件
function generateCSV(data) {
  return new Promise((resolve, reject) => {
    try {
      const records = Array.isArray(data) ? data : [data]
      const headers = ['设备名称', '型号', '序列号', 'IMEI', 'MEID', '系统版本', '存储容量', '颜色', '持有人', '扣押时间', '扣押地点', '备注']
      const keys = ['deviceName', 'model', 'serialNumber', 'imei', 'meid', 'systemVersion', 'storage', 'color', 'owner', 'seizureTime', 'seizureLocation', 'remarks']
      
      // 创建CSV内容
      let csvContent = '\uFEFF' + headers.join(',') + '\n'
      
      records.forEach(record => {
        const row = keys.map(key => {
          const value = (record[key] || '').toString()
          if (value.includes(',') || value.includes('\n') || value.includes('"')) {
            return `"${value.replace(/"/g, '""')}"`
          }
          return value
        }).join(',')
        csvContent += row + '\n'
      })
      
      // 写入临时文件
      const fs = wx.getFileSystemManager()
      const fileName = `扣押记录_${Date.now()}.csv`
      const filePath = `${wx.env.USER_DATA_PATH}/${fileName}`
      
      fs.writeFile({
        filePath: filePath,
        data: csvContent,
        encoding: 'utf8',
        success: () => resolve(filePath),
        fail: (err) => reject(new Error('保存文件失败: ' + err.errMsg))
      })
    } catch (error) {
      reject(error)
    }
  })
}

Page({
  data: {
    records: [],
    searchKeyword: '',
    page: 1,
    pageSize: 10,
    total: 0,
    hasMore: true,
    loading: false,
    isAllSelected: false
  },

  onShow() {
    this.loadRecords()
  },

  onPullDownRefresh() {
    this.setData({ page: 1 })
    this.loadRecords().finally(() => {
      wx.stopPullDownRefresh()
    })
  },

  onReachBottom() {
    if (this.data.hasMore && !this.data.loading) {
      this.loadMore()
    }
  },

  // 加载记录列表
  loadRecords() {
    const records = wx.getStorageSync('seizureRecords') || []
    const { searchKeyword, page, pageSize } = this.data
    
    let list = [...records]
    
    // 搜索过滤
    if (searchKeyword) {
      list = list.filter(r => 
        (r.deviceName && r.deviceName.includes(searchKeyword)) ||
        (r.serialNumber && r.serialNumber.includes(searchKeyword)) ||
        (r.owner && r.owner.includes(searchKeyword))
      )
    }
    
    // 按时间倒序
    list.sort((a, b) => new Date(b.createTime) - new Date(a.createTime))
    
    // 分页
    const start = 0
    const end = page * pageSize
    const pageList = list.slice(start, end).map(r => ({ ...r, selected: false }))
    
    this.setData({
      records: pageList,
      total: list.length,
      hasMore: pageList.length < list.length,
      isAllSelected: false
    })
  },

  // 加载更多
  loadMore() {
    if (this.data.loading || !this.data.hasMore) return
    
    this.setData({
      page: this.data.page + 1
    }, () => {
      this.loadRecords()
    })
  },

  // 搜索输入
  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value })
  },

  // 搜索
  onSearch() {
    this.setData({ page: 1 }, () => {
      this.loadRecords()
    })
  },

  // 清除搜索
  clearSearch() {
    this.setData({ searchKeyword: '' }, () => {
      this.loadRecords()
    })
  },

  // 查看记录详情
  viewRecord(e) {
    const record = e.currentTarget.dataset.record
    
    if (this.data.selectedCount > 0) {
      const index = this.data.records.findIndex(r => r.id === record.id)
      if (index !== -1) {
        this.toggleSelect({ currentTarget: { dataset: { index } } })
      }
      return
    }
    
    wx.navigateTo({
      url: '/pages/recognize/recognize?data=' + encodeURIComponent(JSON.stringify(record)) + '&readonly=true'
    })
  },

  // 阻止冒泡
  stopPropagation() {},

  // 切换选择状态
  toggleSelect(e) {
    const index = e.currentTarget.dataset.index
    const key = `records[${index}].selected`
    this.setData({ [key]: !this.data.records[index].selected }, () => {
      const allSelected = this.data.records.every(r => r.selected)
      this.setData({ isAllSelected: allSelected })
    })
  },

  // 全选/取消全选
  selectAll() {
    const newValue = !this.data.isAllSelected
    const records = this.data.records.map(r => ({ ...r, selected: newValue }))
    this.setData({ records, isAllSelected: newValue })
  },

  // 导出单条记录
  exportSingle(e) {
    const record = e.currentTarget.dataset.record
    this.doExport([record])
  },

  // 批量导出
  batchExport() {
    const selectedRecords = this.data.records.filter(r => r.selected)
    if (selectedRecords.length === 0) {
      wx.showToast({ title: '请选择要导出的记录', icon: 'none' })
      return
    }
    this.doExport(selectedRecords)
  },

  // 执行导出
  async doExport(records) {
    wx.showLoading({ title: '导出中...' })
    
    try {
      const tempPath = await generateCSV(records)
      
      wx.openDocument({
        filePath: tempPath,
        fileType: 'xlsx',
        showMenu: true,
        success: () => {
          this.setData({
            records: this.data.records.map(r => ({ ...r, selected: false })),
            isAllSelected: false
          })
          wx.showToast({ title: '导出成功', icon: 'success' })
        },
        fail: () => {
          wx.shareFileMessage({
            filePath: tempPath,
            success: () => wx.showToast({ title: '分享成功', icon: 'success' }),
            fail: () => wx.showToast({ title: '打开文件失败', icon: 'none' })
          })
        }
      })
    } catch (error) {
      wx.showToast({ title: error.message || '导出失败', icon: 'none' })
    }
  },

  // 删除记录
  deleteRecord(e) {
    const record = e.currentTarget.dataset.record
    const index = e.currentTarget.dataset.index
    
    wx.showModal({
      title: '确认删除',
      content: '确定要删除这条记录吗？删除后不可恢复。',
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          const records = wx.getStorageSync('seizureRecords') || []
          const filtered = records.filter(r => r.id !== record.id)
          wx.setStorageSync('seizureRecords', filtered)
          
          const newRecords = [...this.data.records]
          newRecords.splice(index, 1)
          
          this.setData({
            records: newRecords,
            total: this.data.total - 1
          })
          
          wx.showToast({ title: '删除成功', icon: 'success' })
        }
      }
    })
  },

  // 批量删除
  batchDelete() {
    const selectedIds = this.data.records.filter(r => r.selected).map(r => r.id)
    if (selectedIds.length === 0) return
    
    wx.showModal({
      title: '确认删除',
      content: `确定要删除选中的 ${selectedIds.length} 条记录吗？`,
      confirmColor: '#ff4d4f',
      success: (res) => {
        if (res.confirm) {
          let records = wx.getStorageSync('seizureRecords') || []
          records = records.filter(r => !selectedIds.includes(r.id))
          wx.setStorageSync('seizureRecords', records)
          
          this.setData({ page: 1, isAllSelected: false }, () => {
            this.loadRecords()
          })
          
          wx.showToast({ title: '删除成功', icon: 'success' })
        }
      }
    })
  },

  // 格式化时间
  formatTime(timeStr) {
    if (!timeStr) return '-'
    const date = new Date(timeStr)
    const now = new Date()
    const isToday = date.toDateString() === now.toDateString()
    
    if (isToday) {
      return date.getHours().toString().padStart(2, '0') + ':' + 
             date.getMinutes().toString().padStart(2, '0')
    }
    
    return (date.getMonth() + 1) + '/' + date.getDate()
  },

  // 返回首页
  goToHome() {
    wx.switchTab({ url: '/pages/index/index' })
  }
})
