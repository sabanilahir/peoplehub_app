export const REIMBURSEMENT_BPMN_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI"
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC"
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI"
                  xmlns:flowable="http://flowable.org/bpmn"
                  id="Definitions_Reimbursement"
                  targetNamespace="http://flowable.org/bpmn20">
  <bpmn:process id="reimbursement-process" name="Klaim &amp; Approval Reimbursement (Potong Saldo Petty Cash)" isExecutable="true">
    <bpmn:startEvent id="StartEvent_Reimbursement" name="Pengajuan Reimbursement"/>
    <bpmn:sequenceFlow id="Flow_RB_Start" sourceRef="StartEvent_Reimbursement" targetRef="Task_Manager"/>

    <bpmn:userTask id="Task_Manager" name="Approval Atasan Langsung"
                   flowable:candidateGroups="manager,supervisor,hr_manager,superadmin">
      <bpmn:documentation>Persetujuan atasan langsung atas klaim biaya operasional karyawan.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_Gw" sourceRef="Task_Manager" targetRef="Gateway_Manager"/>
    <bpmn:exclusiveGateway id="Gateway_Manager" name="Keputusan Atasan"/>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_OK" name="Disetujui" sourceRef="Gateway_Manager" targetRef="Task_FinanceVerify">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_RB_Mgr_No" name="Ditolak" sourceRef="Gateway_Manager" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_FinanceVerify" name="Verifikasi Nota &amp; Finance"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Verifikasi kwitansi dan sumber dana (Potong Petty Cash GA/Sales atau Transfer Finance).</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Fin_Gw" sourceRef="Task_FinanceVerify" targetRef="Gateway_Finance"/>
    <bpmn:exclusiveGateway id="Gateway_Finance" name="Keputusan Finance"/>
    <bpmn:sequenceFlow id="Flow_RB_Fin_OK" name="Disetujui" sourceRef="Gateway_Finance" targetRef="Task_Disbursement">
      <bpmn:conditionExpression>\${approved == true}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>
    <bpmn:sequenceFlow id="Flow_RB_Fin_No" name="Ditolak" sourceRef="Gateway_Finance" targetRef="End_Rejected">
      <bpmn:conditionExpression>\${approved == false}</bpmn:conditionExpression>
    </bpmn:sequenceFlow>

    <bpmn:userTask id="Task_Disbursement" name="Pencairan &amp; Pengurangan Pemakaian"
                   flowable:candidateGroups="hr_manager,admin,superadmin">
      <bpmn:documentation>Pencairan reimbursement dan pengurangan saldo PettyCashFund bila sumber dana Potong Petty Cash.</bpmn:documentation>
    </bpmn:userTask>
    <bpmn:sequenceFlow id="Flow_RB_Disb_End" sourceRef="Task_Disbursement" targetRef="End_Disbursed"/>

    <bpmn:endEvent id="End_Disbursed" name="Reimbursement Cair"/>
    <bpmn:endEvent id="End_Rejected" name="Reimbursement Ditolak"/>
  </bpmn:process>

  <bpmndi:BPMNDiagram id="BPMNDiagram_Reimbursement">
    <bpmndi:BPMNPlane id="BPMNPlane_Reimbursement" bpmnElement="reimbursement-process">
      <bpmndi:BPMNShape id="StartEvent_Reimbursement_di" bpmnElement="StartEvent_Reimbursement"><dc:Bounds x="80" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Manager_di" bpmnElement="Task_Manager"><dc:Bounds x="170" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Manager_di" bpmnElement="Gateway_Manager" isMarkerVisible="true"><dc:Bounds x="370" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_FinanceVerify_di" bpmnElement="Task_FinanceVerify"><dc:Bounds x="470" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_Finance_di" bpmnElement="Gateway_Finance" isMarkerVisible="true"><dc:Bounds x="670" y="155" width="50" height="50"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_Disbursement_di" bpmnElement="Task_Disbursement"><dc:Bounds x="770" y="140" width="160" height="80"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Disbursed_di" bpmnElement="End_Disbursed"><dc:Bounds x="980" y="162" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="End_Rejected_di" bpmnElement="End_Rejected"><dc:Bounds x="530" y="290" width="36" height="36"/></bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_RB_Start_di" bpmnElement="Flow_RB_Start">
        <di:waypoint x="116" y="180"/><di:waypoint x="170" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Mgr_Gw_di" bpmnElement="Flow_RB_Mgr_Gw">
        <di:waypoint x="330" y="180"/><di:waypoint x="370" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Mgr_OK_di" bpmnElement="Flow_RB_Mgr_OK">
        <di:waypoint x="420" y="180"/><di:waypoint x="470" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Mgr_No_di" bpmnElement="Flow_RB_Mgr_No">
        <di:waypoint x="395" y="205"/><di:waypoint x="395" y="308"/><di:waypoint x="530" y="308"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Fin_Gw_di" bpmnElement="Flow_RB_Fin_Gw">
        <di:waypoint x="630" y="180"/><di:waypoint x="670" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Fin_OK_di" bpmnElement="Flow_RB_Fin_OK">
        <di:waypoint x="720" y="180"/><di:waypoint x="770" y="180"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Fin_No_di" bpmnElement="Flow_RB_Fin_No">
        <di:waypoint x="695" y="205"/><di:waypoint x="695" y="308"/><di:waypoint x="566" y="308"/>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_RB_Disb_End_di" bpmnElement="Flow_RB_Disb_End">
        <di:waypoint x="930" y="180"/><di:waypoint x="980" y="180"/>
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;

export const DEFAULT_REIMBURSEMENT_BPM_FORMS = {
  StartEvent_Reimbursement: {
    elementId: 'StartEvent_Reimbursement',
    elementName: 'Pengajuan Reimbursement',
    elementType: 'bpmn:StartEvent',
    title: 'Formulir Klaim Reimbursement (Terhubung ke Petty Cash)',
    description: 'Diisi oleh karyawan dengan pilihan sumber dana Potong Petty Cash atau Transfer Finance',
    decisionType: 'none',
    fields: [
      { id: 'category', label: 'Kategori Klaim', type: 'dropdown', required: true, options: 'Servis / BBM, Operasional Lapangan, Transport & Akomodasi, Kesehatan, Perlengkapan Kerja, Lainnya' },
      { id: 'title', label: 'Judul Klaim', type: 'text', required: true },
      { id: 'amount', label: 'Nominal (Rp)', type: 'number', required: true },
      { id: 'fundingSource', label: 'Sumber Dana', type: 'dropdown', required: true, options: 'POTONG_PETTY_CASH, TRANSFER_FINANCE' },
      { id: 'pettyCashDepartment', label: 'Potong Saldo Petty Cash Dept', type: 'dropdown', required: false, options: 'GA, SALES' },
      { id: 'expenseDate', label: 'Tanggal Transaksi', type: 'date', required: true },
      { id: 'description', label: 'Keterangan / No. Nota', type: 'textarea', required: false },
    ],
  },
  Task_Manager: {
    elementId: 'Task_Manager',
    elementName: 'Approval Atasan Langsung',
    elementType: 'bpmn:UserTask',
    title: 'Persetujuan Atasan Langsung',
    description: 'Validasi pengeluaran operasional oleh atasan pemohon',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Atasan', type: 'textarea', required: false },
    ],
  },
  Task_FinanceVerify: {
    elementId: 'Task_FinanceVerify',
    elementName: 'Verifikasi Nota & Finance',
    elementType: 'bpmn:UserTask',
    title: 'Audit Nota & Sumber Dana Finance',
    description: 'Verifikasi keabsahan nota dan penentuan pemotongan saldo Petty Cash',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Catatan Finance', type: 'textarea', required: false },
    ],
  },
  Task_Disbursement: {
    elementId: 'Task_Disbursement',
    elementName: 'Pencairan & Pengurangan Pemakaian',
    elementType: 'bpmn:UserTask',
    title: 'Pencairan & Potong Saldo Pemakaian',
    description: 'Pencairan klaim dan pemotongan saldo PettyCashFund bila sumber dana POTONG_PETTY_CASH',
    decisionType: 'approval',
    fields: [
      { id: 'note', label: 'Referensi Pencairan', type: 'text', required: false },
    ],
  },
};

